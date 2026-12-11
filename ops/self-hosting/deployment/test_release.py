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

if __name__=='__main__':unittest.main()
