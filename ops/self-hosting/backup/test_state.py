"""중요한 감시 판정과 원자적 상태 저장을 확인한다. 운영 접속 없음."""
import datetime
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import importlib.util
from concurrent.futures import ThreadPoolExecutor
from state import atomic_json, evaluate
from backup import validate
from r2 import request, PREFIX

watch_path = Path(__file__).resolve().parents[3] / 'tools/check-self-hosting-backup.py'
spec = importlib.util.spec_from_file_location('backup_watch', watch_path)
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)


class BackupStateTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime.datetime(2026, 12, 11, tzinfo=datetime.timezone.utc)
        self.success = {'status': 'succeeded', 'completedAt': self.now.isoformat(), 'verified': True, 'snapshotId': 'a' * 64}

    def test_normal_missing_failed_interrupted_and_stale(self):
        self.assertEqual(evaluate({}, self.now)['state'], 'missing')
        state = {'lastSuccess': self.success, 'latestAttempt': self.success}
        self.assertTrue(evaluate(state, self.now)['healthy'])
        failed = {**state, 'latestAttempt': {'status': 'failed'}}
        self.assertEqual(evaluate(failed, self.now)['state'], 'failed')
        self.assertEqual(failed['lastSuccess'], self.success)
        running = {**state, 'latestAttempt': {'status': 'running', 'startedAt': (self.now - datetime.timedelta(minutes=31)).isoformat()}}
        self.assertEqual(evaluate(running, self.now)['state'], 'interrupted')
        self.assertEqual(evaluate(state, self.now + datetime.timedelta(hours=31))['state'], 'stale')

    def test_invalid_and_unverified_state(self):
        self.assertEqual(evaluate({'lastSuccess': {'completedAt': 'bad'}}, self.now)['state'], 'invalid')
        self.assertEqual(evaluate({'lastSuccess': {**self.success, 'verified': False}}, self.now)['state'], 'unverified')

    def test_atomic_private_status_file(self):
        with tempfile.TemporaryDirectory() as root:
            file = Path(root) / 'status.json'
            atomic_json(file, self.success)
            self.assertEqual(json.loads(file.read_text()), self.success)
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)

    def test_parallel_status_writes_remain_complete_and_private(self):
        with tempfile.TemporaryDirectory() as root:
            file = Path(root) / 'status.json'
            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(lambda index: atomic_json(file, {'index': index, 'body': 'x' * 4096}), range(20)))
            self.assertIn(json.loads(file.read_text())['index'], range(20))
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)
            self.assertEqual(list(Path(root).glob('*.new')), [])

    def test_cannot_target_operating_database(self):
        for db in ['postgres', 'teachers_restore_baseline', 'production']:
            with self.assertRaises(RuntimeError):
                validate({'profile': 'rehearsal', 'database': db})
        with self.assertRaises(RuntimeError):
            validate({'profile': 'production', 'database': 'teachers_app_verify_demo'})

    def test_external_read_only_watch_rejects_missing_stale_and_failed_status(self):
        health = {'checkedAt': self.now.isoformat(), 'lastSuccessAt': self.now.isoformat(),
                  'offsiteVerifiedAt': self.now.isoformat(), 'healthy': True, 'state': 'healthy'}
        self.assertEqual(watch.evaluate_remote(health, self.now), 'healthy')
        self.assertEqual(watch.evaluate_remote({}, self.now), 'invalid_status')
        self.assertEqual(watch.evaluate_remote({**health, 'healthy': False}, self.now), 'backup_incident')
        self.assertEqual(watch.evaluate_remote(health, self.now + datetime.timedelta(minutes=46)), 'monitor_stale')
        self.assertEqual(watch.evaluate_remote({**health, 'lastSuccessAt': (self.now - datetime.timedelta(hours=31)).isoformat()}, self.now), 'backup_stale')
        self.assertEqual(watch.evaluate_remote({**health, 'offsiteVerifiedAt': (self.now - datetime.timedelta(hours=31)).isoformat()}, self.now), 'offsite_stale')

    def test_r2_client_blocks_delete_and_non_backup_paths_before_network(self):
        for method, key in [('DELETE', PREFIX + 'repository/config'), ('PUT', 'report/photo.jpg'), ('HEAD', '')]:
            with self.assertRaises(RuntimeError):
                request({}, method, key)

    def test_production_backup_target_and_phase_are_bound(self):
        import backup
        root=Path('/srv/scj/db/teachersquare/backup-production')
        config={'profile':'production','phase':'prepared','database':'teachers_restore_demo_ready',
                'runtimeId':'a'*32,'repository':str(root/'repository')}
        with patch.object(backup,'PROFILE','production'),patch.object(backup,'ROOT',root):
            validate(config)
            validate({**config,'phase':'active','database':'teachers_live_demo'})
            for changes in [{'phase':'active'},{'database':'postgres'},{'runtimeId':'wrong'},
                            {'repository':'/tmp/repository'},{'profile':'rehearsal'}]:
                with self.assertRaises(RuntimeError):validate({**config,**changes})

    def test_prepared_success_does_not_prove_operating_backup(self):
        health={'checkedAt':self.now.isoformat(),'lastSuccessAt':self.now.isoformat(),
                'offsiteVerifiedAt':self.now.isoformat(),'healthy':True,'state':'healthy',
                'profile':'production','phase':'prepared'}
        self.assertEqual(watch.evaluate_remote(health,self.now,profile='production'),'wrong_database_phase')
        self.assertEqual(watch.evaluate_remote(health,self.now,profile='production',expected_phase='prepared'),'healthy')
        active={**health,'phase':'active'}
        self.assertEqual(watch.evaluate_remote(active,self.now,profile='production'),'healthy')
        old=(self.now-datetime.timedelta(hours=3)).isoformat()
        self.assertEqual(watch.evaluate_remote({**active,'lastSuccessAt':old},self.now,profile='production'),'backup_stale')
        self.assertEqual(watch.evaluate_remote({**active,'offsiteVerifiedAt':old},self.now,profile='production'),'offsite_stale')


if __name__ == '__main__':
    unittest.main()
