const navigation = [
  { destination: "review", label: "回顾" },
  { destination: "diary", label: "手账" },
  { destination: "relax", label: "放松一下" },
  { destination: "book", label: "答案之书" },
  { destination: "talk", label: "找人聊" },
  { destination: "memory", label: "记忆" },
  { destination: "history", label: "历史记录" },
  { destination: "acct", label: "登录/注册", labelId: "navAcctTxt" },
  { destination: "mgmt", label: "账号管理" },
  { destination: "setting", label: "设置" },
];

export function WaterScene() {
  return (
    <>
      <canvas id="c" aria-hidden="true" />
      <canvas id="star" aria-hidden="true" />
      <img
        id="logo"
        alt="UFEEL — Utopia For Entire Embraced Life"
        src="/assets/logo.png"
        width={520}
        height={182}
      />
      <div id="hot">
        <canvas id="tide" aria-hidden="true" />
        <nav id="nav" aria-label="功能导航">
          {navigation.map(({ destination, label, labelId }) => (
            <button key={destination} type="button" className="nbtn" data-go={destination}>
              <span className="dot" />
              <span className="txt" id={labelId}>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}
