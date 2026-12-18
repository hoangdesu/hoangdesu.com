// Hoa mai, the yellow apricot blossom of a southern Tết, drifting down the page.

const PETALS = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 12 + ((i * 5) % 9),
  fall: 10 + ((i * 7) % 6),
  sway: 2.4 + (i % 4) * 0.6,
  delay: -((i * 1.9) % 14),
}));

function Blossom({ size }: { size: number }) {
  return (
    <svg viewBox='-10 -10 20 20' width={size} height={size}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse key={angle} cx='0' cy='-4.8' rx='3.2' ry='4.8' fill='#ffd23f' transform={`rotate(${angle})`} />
      ))}
      <circle r='2.2' fill='#f08c00' />
    </svg>
  );
}

export default function Petals() {
  return (
    <div className='petals' aria-hidden='true'>
      {PETALS.map(({ left, size, fall, sway, delay }, i) => (
        <span
          key={i}
          className='petal'
          style={{ left: `${left}%`, animationDuration: `${fall}s`, animationDelay: `${delay}s` }}
        >
          <span className='petal-sway' style={{ animationDuration: `${sway}s` }}>
            <Blossom size={size} />
          </span>
        </span>
      ))}
    </div>
  );
}
