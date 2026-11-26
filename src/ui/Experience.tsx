import "../styles/experience.css";
import { AccountDialogs } from "./AccountDialogs";
import { AnswerBook } from "./AnswerBook";
import { Composer } from "./Composer";
import { PrivacyDialog } from "./PrivacyDialog";
import { WaterScene } from "./WaterScene";

function StartupNotices() {
  return (
    <>
      <div id="bootError" hidden>
        <div className="be-box" role="alert">
          <div className="be-t">页面没能启动</div>
          <div className="be-msg">请刷新后重试。若是从聊天软件打开的，可以切到系统浏览器。</div>
        </div>
      </div>
      <div id="inAppTip" hidden>
        <div className="be-box">
          <div className="be-t">在聊天软件里打开可能点不动</div>
          <div className="be-msg">右上角「···」→ 用其他应用打开 → <b>安卓选浏览器，iPhone 选 Safari</b></div>
        </div>
      </div>
    </>
  );
}

export default function Experience() {
  return (
    <>
      <WaterScene />
      <Composer />
      <PrivacyDialog />
      <AccountDialogs />
      <StartupNotices />
      <AnswerBook />
      <button type="button" id="btn" title="切换明暗" aria-label="切换明暗">◐</button>
    </>
  );
}
