import {appPath} from '../../../shared/app-path.mjs';
import MemberArea from '../../components/MemberArea';

export default function Page() {
  return <MemberArea allowEducationOnly><main className="overview"><a href={appPath("/")}>교사광장으로 이동</a></main></MemberArea>;
}
