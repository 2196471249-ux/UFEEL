import { Settings } from "./Settings";

const expressions = ["want", "think", "gentle", "avoid"];

const personas = [
  { id: "auto", label: "自动" },
  { id: "gentle", label: "温和平静型" },
  { id: "warm", label: "热烈主动型" },
  { id: "calm", label: "冷静客观型" },
];

function Dango() {
  return (
    <button type="button" id="dango" data-st="want" title="写下来" aria-label="写下来">
      <span className="breath">
        <span className="face">
          {expressions.map((expression) => (
            <img key={expression} className={`tz tz-${expression}`} alt="" src={`/assets/dango-${expression}.png`} />
          ))}
        </span>
      </span>
    </button>
  );
}

function PersonaPicker() {
  return (
    <div id="personaBar" className="pbar">
      <div className="pbar-caps">
        {personas.map(({ id, label }) => (
          <button key={id} type="button" className="p-cap" data-p={id}>
            <span className="dot" />
            {label}
          </button>
        ))}
      </div>
      <div className="pbar-sub">
        <span id="personaAutoTag" className="pbar-tag" hidden />
      </div>
    </div>
  );
}

export function Composer() {
  return (
    <div id="pad">
      <div id="box">
        <div id="field">
          <div id="fieldTop">
            <span id="day">记录到 今天</span>
            <button type="button" id="modelTag" title="打开模型设置">…</button>
          </div>
          <textarea id="ta" aria-label="写下你想说的话" placeholder="写点什么…" rows={1} />
        </div>
        <Dango />
      </div>
      <PersonaPicker />
      <div id="queue" />
      <div id="padNote" />
      <div id="reply" />
      <Settings />
      <div id="history" />
    </div>
  );
}
