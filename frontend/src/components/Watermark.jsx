import { useAuth } from '../context/AuthContext.jsx';

/**
 * Dynamic DRM watermark — draws the reader's identity diagonally across the
 * content so screenshots can be traced back to the account.
 */
export default function Watermark() {
  const { user } = useAuth();
  const text = `${user?.email || user?.username || 'reader'} · ${new Date().toLocaleString('th-TH')}`;
  const rows = 7;
  const cols = 5;
  const marks = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      marks.push(
        <span
          key={`${r}-${c}`}
          style={{
            left: `${c * 22 - 8}%`,
            top: `${(r * 100) / rows + 4}%`,
          }}
        >
          {text}
        </span>
      );
    }
  }
  return <div className="watermark" aria-hidden="true">{marks}</div>;
}
