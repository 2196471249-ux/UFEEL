import type { ReactNode } from "react";

interface AccountDialogProps {
  id: string;
  title: string;
  titleId: string;
  closeId: string;
  panelClass?: string;
  bodyId?: string;
  buttonId?: string;
  tipId?: string;
  children?: ReactNode;
  actions?: ReactNode;
}

function AccountDialog({
  id,
  title,
  titleId,
  closeId,
  panelClass,
  bodyId,
  buttonId,
  tipId,
  children,
  actions,
}: AccountDialogProps) {
  return (
    <div id={id} hidden>
      <div className={panelClass ? "ac-box " + panelClass : "ac-box"} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ac-head">
          <span className="ac-title" id={titleId}>{title}</span>
          <button type="button" className="ac-x" id={closeId} title="关闭" aria-label="关闭">×</button>
        </div>
        <div className="ac-body" id={bodyId}>
          {children}
        </div>
        <div className="ac-foot">
          <div className="ac-btns" id={buttonId}>{actions}</div>
          {tipId && <div className="ac-tip" id={tipId} role="status" />}
        </div>
      </div>
    </div>
  );
}

export function AccountDialogs() {
  return (
    <>
      <AccountDialog
        id="acct"
        title="登录 / 注册"
        titleId="acTitle"
        closeId="acX"
        bodyId="acBody"
        buttonId="acBtns"
        tipId="acTip"
      />
      <AccountDialog
        id="mgmt"
        title="账号管理"
        titleId="mgTitle"
        closeId="mgX"
        panelClass="mg-box"
        bodyId="mgBody"
        buttonId="mgBtns"
        tipId="mgTip"
      />
      <AccountDialog
        id="pbarLogin"
        title="使用自动风格"
        titleId="pblTitle"
        closeId="pblX"
        panelClass="pbl-box"
        actions={
          <>
            <button type="button" className="ac-btn" id="pblGo">去登录 / 注册</button>
            <button type="button" className="ac-btn ghost" id="pblLater">以后再说</button>
          </>
        }
      >
        <p className="pbl-p">登录本机资料后，可以填写偏好调查，让团子根据你的偏好自动选择回复风格。</p>
        <p className="pbl-p pbl-dim">游客也可以直接选择一种固定风格。</p>
      </AccountDialog>
      <AccountDialog
        id="invite"
        title="要不要先登录？"
        titleId="ivTitle"
        closeId="ivX"
        panelClass="iv-box"
        actions={
          <>
            <button type="button" className="ac-btn" id="ivGo">去登录 / 注册</button>
            <button type="button" className="ac-btn ghost" id="ivBrowse">先随便看看</button>
          </>
        }
      >
        <p className="pbl-p">本机资料可以保存你的偏好、人格选择和记忆，下次用这个浏览器打开时可以继续使用。</p>
        <p className="pbl-p pbl-dim">也可以先以游客身份体验。</p>
      </AccountDialog>
      <AccountDialog
        id="prefSurvey"
        title="1 分钟小调查：你希望团子怎么回你"
        titleId="psTitle"
        closeId="psX"
        panelClass="ps-box"
        bodyId="psBody"
        tipId="psTip"
        actions={
          <>
            <button type="button" className="ac-btn" id="psSubmit">提交</button>
            <button type="button" className="ac-btn ghost" id="psSkip">先跳过，以后在设置里做</button>
          </>
        }
      />
      <AccountDialog
        id="vault"
        title="本机人格库"
        titleId="vtTitle"
        closeId="vtX"
        panelClass="vt-box"
        buttonId="vtBtns"
        tipId="vtTip"
        actions={<button type="button" className="ac-btn" id="vtOk">关闭</button>}
      >
        <div id="vtEdit" hidden>
          <p className="vt-lead">在这里编辑三份人格提示词。修改保存在当前浏览器。</p>
          <div className="vt-bar">
            <button type="button" className="ac-btn" id="vtExport">导出备份（JSON）</button>
            <button type="button" className="ac-btn ghost" id="vtReset">恢复默认</button>
          </div>
          <div id="vtList" />
        </div>
      </AccountDialog>
    </>
  );
}
