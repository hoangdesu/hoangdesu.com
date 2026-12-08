import Link from 'next/link';

import Lanterns from './_components/Lanterns';

export default function NotFound() {
  return (
    <main className='lost'>
      <div className='lost-wire'>
        <Lanterns />
      </div>
      <p className='lost-code'>404</p>
      <h2 className='lost-title' lang='vi'>
        Lạc đường rồi!
      </h2>
      <p className='lost-text'>
        You took a wrong turn somewhere in the <span lang='vi'>hẻm</span>. Happens to everyone in Sài Gòn.
      </p>
      <Link href='/' className='lost-home'>
        <span aria-hidden='true'>🛵</span> <span lang='vi'>Về nhà</span> · take me home
      </Link>
    </main>
  );
}
