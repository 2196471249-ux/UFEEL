import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import Experience from './ui/Experience';
import { startExperience } from './experience/start';

function App() {
  useLayoutEffect(() => {
    try {
      return startExperience();
    } catch (error) {
      console.error('[UFEEL] 启动失败', error);
      const notice = document.getElementById('bootError');
      if (notice) notice.hidden = false;
    }
  }, []);

  return (
    <>
      <Experience />
      <div id="storageWarning" className="storage-warning" role="status" hidden>
        浏览器未能保存部分 UFEEL 数据。请检查存储权限或剩余空间。
      </div>
    </>
  );
}

const element = document.getElementById('root');
if (!element) throw new Error('Missing application root');
const root = createRoot(element);
root.render(<App />);
import.meta.hot?.dispose(() => root.unmount());
