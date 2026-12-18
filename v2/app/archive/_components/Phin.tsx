// Cà phê sữa đá: a phin filter dripping into a glass of condensed milk and ice.

export default function Phin() {
  return (
    <span className='phin' data-tip='cà phê sữa đá' tabIndex={0}>
      <svg viewBox='0 0 32 40' role='img' aria-label='cà phê sữa đá, Vietnamese iced coffee'>
        <rect x='13.5' y='0.5' width='5' height='2.2' rx='1' fill='#9aa3ad' />
        <rect x='9' y='2.5' width='14' height='3' rx='1.2' fill='#cfd6dd' />
        <path d='M10 5.5 H22 L21 15.5 H11 Z' fill='#aab3bd' />
        <path d='M12.6 7.5 L13 14' stroke='#e9eef2' strokeWidth='1' strokeLinecap='round' opacity='0.7' />
        <rect x='5' y='15.5' width='22' height='2.2' rx='1.1' fill='#d5dbe1' />
        <circle className='phin-drip' cx='16' cy='18.6' r='0.9' fill='#7a4423' />
        <path d='M8.87 26 H23.13 L22.25 38.3 H9.75 Z' fill='#6b3a1e' />
        <path d='M9.4 33.5 H22.6 L22.25 38.3 H9.75 Z' fill='#f1dcb0' />
        <rect x='11' y='24.6' width='4' height='4' rx='0.8' transform='rotate(-12 13 26.6)' fill='#fff' opacity='0.55' />
        <rect x='16.8' y='25' width='3.6' height='3.6' rx='0.8' transform='rotate(14 18.6 26.8)' fill='#fff' opacity='0.45' />
        <path
          d='M8 19.5 H24 L22.6 39 H9.4 Z'
          fill='#fff'
          fillOpacity='0.06'
          stroke='#fff'
          strokeOpacity='0.55'
          strokeWidth='0.8'
          strokeLinejoin='round'
        />
      </svg>
    </span>
  );
}
