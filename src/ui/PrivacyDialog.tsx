export function PrivacyDialog() {
  return (
    <div id="pv" hidden>
      <div className="pv-box" role="dialog" aria-modal="true" aria-labelledby="pvTitle">
        <div className="pv-head">
          <span className="pv-title" id="pvTitle">UFEEL 用户隐私说明</span>
          <span className="pv-ver" id="pvVer" />
        </div>
        <div className="pv-body" id="pvBody">
          <p className="pv-p">UFEEL 提供由 AI 生成的情绪陪伴回复。使用前，请了解哪些信息会保存在浏览器，哪些会发给模型服务。</p>

          <h3 className="pv-h">保存在当前浏览器的信息</h3>
          <p className="pv-p">本机资料、偏好、设置、历史记录、记忆和手账保存在当前浏览器中。换用浏览器或访问不同网址时，需要重新建立本机资料。</p>

          <h3 className="pv-h">发送给模型服务的信息</h3>
          <ul className="pv-ul">
            <li>发送对话时，文字和生成回复所需的上下文会经 UFEEL 的服务接口转发给已配置的模型服务商。启用记忆辅助后，相关记忆也可能随请求发送。</li>
            <li>生成手账、附件标题或情绪回顾时，相关记录或文字片段也会通过该接口处理。</li>
            <li>演示模式使用内置回复。模型服务商对收到内容的留存和使用遵循其服务条款及隐私政策。</li>
          </ul>

          <h3 className="pv-h">管理本机数据和同意记录</h3>
          <p className="pv-p">可以在设置中查看或撤回同意，也可以清除本机 UFEEL 数据。清除只作用于当前浏览器的记录。已提交给模型服务商的信息由该服务商处理。</p>

          <h3 className="pv-h">关于情绪陪伴和求助</h3>
          <p className="pv-p">AI 回复可能有误。关于健康、安全或紧急情况，请直接联系你信任的人、当地专业机构或紧急服务。</p>
        </div>
        <div className="pv-foot">
          <span className="pv-check" id="pvCheck" role="checkbox" aria-checked={false} tabIndex={0}>
            <span className="pv-mark" />
            <span>我已完整阅读并同意《UFEEL 用户隐私说明》</span>
          </span>
          <div className="pv-btns">
            <button type="button" className="pv-btn pv-ghost" id="pvNo">不同意</button>
            <button type="button" className="pv-btn" id="pvYes" disabled>同意并进入</button>
          </div>
          <div className="pv-tip" id="pvTip" role="status" />
        </div>
      </div>
    </div>
  );
}
