export function Settings() {
  return (
    <div id="settings">
      <div className="s-state" id="cfgState" role="status" />
      <div className="s-row s-row-wrap">
        <span className="s-label">模型连接</span>
        <button type="button" className="s-act" id="cfgTest">检查连接配置</button>
        <span className="s-hint">模型由 UFEEL 服务配置。</span>
      </div>
      <div className="s-row">
        <span className="s-label">演示模式</span>
        <button type="button" className="s-switch" id="cfgDemo" aria-label="演示模式" />
        <span className="s-hint" id="cfgHint">开启后使用内置回复。</span>
      </div>
      <div className="s-row s-row-wrap">
        <span className="s-label">只要结果</span>
        <button type="button" className="s-switch" id="cfgThink" aria-label="只要结果" />
        <span className="s-hint">开启后只显示最终回复。</span>
      </div>
      <div className="s-row s-row-wrap">
        <span className="s-label">偏好调查</span>
        <span className="s-state" id="prefState">未做</span>
        <button type="button" className="s-act" id="prefRedo">重做调查</button>
        <button type="button" className="s-act" id="prefReset">重置偏好</button>
        <span className="s-hint" id="prefResetHint">重置后，下次登录会再次显示调查。</span>
      </div>
      <div className="s-row s-row-wrap">
        <span className="s-label">记忆辅助</span>
        <button type="button" className="s-switch" id="memAssistSw" aria-label="记忆辅助" />
        <span className="s-hint">开启后，与本次内容相关的记忆会随对话请求发送。</span>
      </div>
      <div className="s-row">
        <span className="s-label">人格库</span>
        <button type="button" className="s-act" id="vaultOpenBtn">本机人格库</button>
        <span className="s-hint">查看和编辑保存在当前浏览器的人格提示词。</span>
      </div>
      <div className="s-row">
        <label className="s-label" htmlFor="cfgPhone">自留联系电话</label>
        <input className="s-input" id="cfgPhone" type="text" spellCheck={false} />
      </div>
      <div className="s-row">
        <label className="s-label" htmlFor="cfgHours">联系时间备注</label>
        <input className="s-input" id="cfgHours" type="text" spellCheck={false} />
      </div>
      <div className="s-row s-danger">
        <span className="s-label">清空数据</span>
        <button type="button" className="s-act" id="cfgWipe">回到最初</button>
        <span className="s-hint" id="cfgWipeHint">清除此浏览器中的 UFEEL 资料、历史记录、记忆、手账和设置。</span>
      </div>
      <div className="s-row s-row-wrap">
        <span className="s-label">隐私说明</span>
        <button type="button" className="s-act" id="pvView">查看</button>
        <button type="button" className="s-act" id="pvBack">撤回同意</button>
        <span className="s-hint" id="pvWhen" />
      </div>
    </div>
  );
}
