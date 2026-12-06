// Link-preview image (1200x630) for X, LinkedIn, WhatsApp etc., in the style of the daily case cards.
// /api/og                                  -> CaseBuddy card for the landing page
// /api/og?title=&description=&type=&difficulty= -> card for one case
// Text comes from the query string and is only drawn into the image.
import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

export const config = { runtime: 'edge' };

const DIFFICULTY: Record<string, [string, string]> = {
  easy: ['#d1fae5', '#047857'],
  medium: ['#fef3c7', '#b45309'],
  hard: ['#fee2e2', '#b91c1c'],
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 800 800">
      <circle cx="400" cy="400" r="400" fill="#ffffff" />
      <path d="M320 250 v-30 a30 30 0 0 1 30 -30 h100 a30 30 0 0 1 30 30 v30" fill="none" stroke="#2563eb" strokeWidth="34" />
      <rect x="180" y="250" width="440" height="330" rx="48" fill="#2563eb" />
      <rect x="370" y="470" width="60" height="60" rx="30" fill="#ffffff" />
      <path d="M330 350 a70 70 0 1 1 100 63 c-20 10 -30 22 -30 40" fill="none" stroke="#ffffff" strokeWidth="44" strokeLinecap="round" />
    </svg>
  );
}

// Inter (SIL Open Font License, see src/assets/fonts/LICENSE-Inter.txt): the built-in font has no bold.
const interRegular = fetch(new URL('../../assets/fonts/Inter-Regular.woff', import.meta.url)).then((r) => r.arrayBuffer());
const interBold = fetch(new URL('../../assets/fonts/Inter-ExtraBold.woff', import.meta.url)).then((r) => r.arrayBuffer());

export default async function handler(req: NextRequest) {
  const fonts = [
    { name: 'Inter', data: await interRegular, weight: 400 as const, style: 'normal' as const },
    { name: 'Inter', data: await interBold, weight: 800 as const, style: 'normal' as const },
  ];
  const q = new URL(req.url).searchParams;
  const title = clip(q.get('title') || '', 90);
  const description = clip(q.get('description') || '', 260);
  const type = cap(q.get('type') || '');
  const difficulty = (q.get('difficulty') || '').toLowerCase();
  const [dBg, dFg] = DIFFICULTY[difficulty] || DIFFICULTY.medium;

  const frame = (children: React.ReactNode) => (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '48px 64px',
        background: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)',
        fontFamily: 'Inter',
        color: '#ffffff',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 34, fontWeight: 800 }}>
          <Logo size={56} />
          CaseBuddy
        </div>
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, letterSpacing: 4, color: '#93c5fd' }}>
          {title ? 'DAILY CASE' : 'DAILY CASE PRACTICE'}
        </div>
      </div>
      {children}
    </div>
  );

  if (!title) {
    return new ImageResponse(
      frame(
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1 }}>
          <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1.1 }}>One case question.</div>
          <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1.1 }}>Every single day.</div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: 32, color: '#dbeafe' }}>
            Solve it → get AI feedback → learn from others
          </div>
        </div>
      ),
      { width: 1200, height: 630, fonts }
    );
  }

  return new ImageResponse(
    frame(
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          marginTop: 32,
          flex: 1,
          background: '#ffffff',
          borderRadius: 32,
          padding: '40px 48px',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', gap: 12 }}>
          {type && (
            <div style={{ display: 'flex', padding: '8px 20px', borderRadius: 999, fontSize: 22, fontWeight: 700, background: '#dbeafe', color: '#1d4ed8' }}>
              {type}
            </div>
          )}
          <div style={{ display: 'flex', padding: '8px 20px', borderRadius: 999, fontSize: 22, fontWeight: 700, background: dBg, color: dFg }}>
            {cap(difficulty || 'medium')}
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: 22, fontSize: 46, fontWeight: 800, lineHeight: 1.15 }}>{title}</div>
        <div style={{ display: 'flex', marginTop: 16, fontSize: 26, lineHeight: 1.4, color: '#334155' }}>{description}</div>
      </div>
    ),
    { width: 1200, height: 630, fonts }
  );
}
