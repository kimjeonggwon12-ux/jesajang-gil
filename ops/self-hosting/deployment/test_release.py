"""운영에 접속하지 않고 공개 빌드 파일의 보존/거절 계약을 검사한다."""
import importlib.util,pathlib,tempfile,unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('release',pathlib.Path(__file__).with_name('release.py'))
release=importlib.util.module_from_spec(spec);spec.loader.exec_module(release)

class StaticRetention(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.temp.name)
  self.app=self.root/'app';self.app.mkdir();self.state=self.root/'state';self.state.mkdir()
  self.pool=self.root/'static';self.files={'chunks/old.js':b'old'};self.commands=[]
  self.patches=[patch.object(release,'APP',self.app),patch.object(release,'ROOT',self.state),
   patch.object(release,'STATIC_POOL',self.pool),patch.object(release,'user',self.user),
   patch.object(release.os,'chown'),patch.object(release.os,'fchown')]
  for p in self.patches:p.start()
 def tearDown(self):
  for p in reversed(self.patches):p.stop()
  self.temp.cleanup()
 def user(self,args,timeout=60):
  self.commands.append(args)
  if args[:2]==['podman','cp']:
   folder=pathlib.Path(args[-1])
   for name,data in self.files.items():
    target=folder/name;target.parent.mkdir(parents=True,exist_ok=True)
    if data is None:target.symlink_to('/etc/passwd')
    else:target.write_bytes(data)
  return 'unused-container'
 def publish(self,letter):return release.publish_static('a'*64,letter*40)
 def test_previous_files_survive_new_release(self):
  self.assertEqual(self.publish('b'),1)
  self.files={'chunks/new.js':b'new'}
  self.assertEqual(self.publish('c'),1)
  self.assertEqual((self.pool/'chunks/old.js').read_bytes(),b'old')
  self.assertEqual((self.pool/'chunks/new.js').read_bytes(),b'new')
  self.assertTrue(all(c[1]!='start' for c in self.commands))
 def test_conflicting_immutable_file_preserves_previous(self):
  self.publish('b');self.files={'chunks/old.js':b'changed'}
  with self.assertRaisesRegex(RuntimeError,'immutable_static_conflict'):self.publish('c')
  self.assertEqual((self.pool/'chunks/old.js').read_bytes(),b'old')
 def test_image_symlink_rejected_and_container_removed(self):
  self.files={'chunks/link.js':None}
  with self.assertRaisesRegex(RuntimeError,'static_symlink_rejected'):self.publish('b')
  self.assertEqual(self.commands[-1][:2],['podman','rm'])
 def test_destination_symlink_rejected(self):
  self.pool.mkdir();(self.pool/'chunks').symlink_to(self.root/'outside')
  with self.assertRaisesRegex(RuntimeError,'static_symlink_rejected'):self.publish('b')

class DeploymentSafety(unittest.TestCase):
 def setUp(self):
  import release_observation as observation
  self.o=observation;self.policy={'parentHighGiB':12,'parentMaxGiB':14,'buildMaxGiB':6,'slotMaxGiB':2,'slots':2,'headroomGiB':2,'buildCpuPercent':200}
  self.good={'effectiveParentBytes':12*observation.GIB,'hostTotalBytes':32*observation.GIB,'hostAvailableBytes':28*observation.GIB}
 def test_old_shared_limit_and_low_host_headroom_fail_closed(self):
  for r in [{**self.good,'effectiveParentBytes':6*self.o.GIB},{**self.good,'hostAvailableBytes':7*self.o.GIB},{**self.good,'hostTotalBytes':24*self.o.GIB}]:
   with self.assertRaisesRegex(RuntimeError,'resource_budget'):self.o.check_budget(r,self.policy)
  self.assertEqual(self.o.check_budget(self.good,self.policy)['requiredBytes'],12*self.o.GIB)
 def test_nested_limit_is_not_hidden_by_larger_parent(self):
  with tempfile.TemporaryDirectory()as d:
   root=pathlib.Path(d);group=root/'group';group.mkdir();(group/'memory.high').write_text(str(12*self.o.GIB));(group/'memory.max').write_text(str(14*self.o.GIB))
   child=group/'user@1002.service/app.slice';child.mkdir(parents=True);(child/'memory.high').write_text(str(6*self.o.GIB))
   mem=root/'meminfo';mem.write_text('MemTotal: 33554432 kB\nMemAvailable: 29360128 kB\n')
   snap=self.o.snapshot(group,mem);self.assertEqual(snap['effectiveParentBytes'],6*self.o.GIB)
   with self.assertRaisesRegex(RuntimeError,'resource_budget'):self.o.check_budget(snap,self.policy)
 def test_resource_rejection_happens_before_build_or_route_change(self):
  with patch.object(release,'state',return_value={}),patch.object(release,'preflight',side_effect=RuntimeError('deployment_resource_budget_review_required')),patch.object(release,'prepare_source')as source,patch.object(release,'route')as route:
   with self.assertRaisesRegex(RuntimeError,'resource_budget'):release.deploy_observed('b'*40,True,None)
   source.assert_not_called();route.assert_not_called()
 def test_failed_observation_keeps_phase_without_exception_secrets(self):
  with tempfile.TemporaryDirectory()as d,patch.object(self.o,'snapshot',return_value=self.good):
   with self.assertRaises(ValueError):
    with self.o.Observation(pathlib.Path(d),'a'*40)as observation:
     observation.stage('static-create');raise ValueError('private-token-must-not-be-logged')
   path=pathlib.Path(d)/('observation-'+'a'*40+'.json');value=path.read_text()
   import json
   result=json.loads(value);self.assertEqual(result['status'],'failed');self.assertEqual(result['phase'],'static-create');self.assertNotIn('private-token',value);self.assertEqual(path.stat().st_mode&0o777,0o600)
 def test_probe_records_status_and_error_kind_without_url_or_secret_details(self):
  import urllib.error
  for error,expected in [(TimeoutError('private-token'),'timeout'),(urllib.error.HTTPError('https://private-token.invalid',503,'private-token',{},None),'http_status')]:
   with patch.object(self.o.urllib.request,'build_opener')as opener:
    opener.return_value.open.side_effect=error;result=self.o.probe('https://fixture.invalid');self.assertEqual(result['error'],expected);self.assertNotIn('private-token',str(result))
 def test_static_phase_sequence_keeps_old_files(self):
  helper=StaticRetention();helper.setUp();phases=[]
  try:
   self.assertEqual(release.publish_static('a'*64,'c'*40,phases.append),1);self.assertEqual(phases,['static-create','static-copy','static-publish'])
  finally:helper.tearDown()

if __name__=='__main__':unittest.main()
