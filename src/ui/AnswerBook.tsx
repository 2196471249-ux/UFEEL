export function AnswerBook() {
  return (
    <>
      <div id="book" hidden>
        <div className="bk-wrap">
          <div className="bk-head">
            <span className="bk-title">答 案 之 书</span>
            <button type="button" className="bk-x" id="bkX" title="关闭" aria-label="关闭">×</button>
          </div>
          <div className="bk-stage"><canvas id="bookcv" aria-hidden="true" /></div>
          <div className="bk-bar">
            <input
              className="bk-inp"
              id="bkQ"
              type="text"
              maxLength={60}
              spellCheck={false}
              autoComplete="off"
              aria-label="写下一个问题"
              placeholder="写下一个问题…"
            />
            <button type="button" className="bk-go" id="bkAsk">ASK</button>
          </div>
          <button type="button" className="bk-ans" id="bkAnswer" hidden>ANSWER</button>
          <div className="bk-hint" id="bkHint">想好了就点 ASK。翻起来以后，按空格让它停下。</div>
        </div>
      </div>
      <div id="env" hidden>
        <div className="env-stage">
          <div className="env" id="envBox">
            <div className="env-back" />
            <div className="env-card" id="envCard">
              <div className="env-q" id="envQ" />
              <div className="env-a" id="envA" />
            </div>
            <div className="env-pocket" />
            <button type="button" className="env-flap" id="envFlap" title="拆开" aria-label="拆开信封" />
          </div>
          <div className="env-btns">
            <button type="button" className="bk-btn" id="envOpen">OPEN</button>
            <button type="button" className="bk-btn" id="envOk" hidden>OK</button>
            <button type="button" className="bk-btn" id="envSave" hidden>保存</button>
          </div>
          <div className="env-hint" id="envHint" />
        </div>
      </div>
    </>
  );
}
