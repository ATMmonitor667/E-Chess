import type { Color } from 'chess.js'
import { memo, useId } from 'react'

export const names: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  r: 'rook',
  b: 'bishop',
  q: 'queen',
  k: 'king',
  w: 'wizard',
  d: 'dragon',
}

// Cut the shadows into the silhouette so details stay crisp at phone sizes.
export const Piece = memo(function Piece({
  type,
  color,
  style = 'Standard',
}: {
  type: string
  color: Color
  style?: 'Standard' | 'Orbital'
}) {
  const id = useId().replace(/:/g, '')
  const orbital = style === 'Orbital'
  if (!orbital && 'pnbrqk'.includes(type)) return <StandardPiece color={color} type={type} />
  const white = color === 'w'
  const ink = white ? '#28292a' : '#101215'
  const face = orbital ? 'url(#' + id + ')' : white ? '#fffefa' : '#48474a'
  const shadow = orbital ? (white ? '#9caac4' : '#10162a') : white ? '#cacacc' : '#313135'
  const glint = white ? '#ffffff' : orbital ? '#8e9bb6' : '#636365'
  const cut = white ? ink : '#111216'
  const foot = (
    <g>
      <path d="M27 68H73L81 77Q86 78 86 84V89Q86 92 83 92H17Q14 92 14 89V84Q14 78 19 77Z" />
      <path stroke="none" fill={shadow} d="M64 70H72L79 78Q84 79 84 84V90H16V86H73Q79 86 76 82Z" />
      <path fill="none" stroke={cut} strokeWidth="3" d="M20 77H80" />
      <path stroke={glint} strokeWidth="2.3" d="M22 81H55" />
    </g>
  )
  const collar = (
    <g>
      <rect x="26" y="62" width="48" height="10" rx="5" />
      <path fill={shadow} stroke="none" d="M61 64H69Q75 67 69 70H31Q28 69 28 67H58Z" />
    </g>
  )
  return (
    <svg
      viewBox="0 0 100 100"
      data-piece={type}
      className="piece"
      aria-hidden="true"
      fill={face}
      stroke={ink}
      strokeWidth="3.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {orbital && (
        <defs>
          <linearGradient id={id} x1="0" y1="0.35" x2="1" y2="0.6">
            <stop stopColor={white ? '#dde5f6' : '#272d3b'} />
            <stop offset=".26" stopColor={white ? '#fff' : '#68738d'} />
            <stop offset=".56" stopColor={white ? '#f6faff' : '#30384b'} />
            <stop offset=".86" stopColor={white ? '#b5c3d9' : '#171d2c'} />
            <stop offset="1" stopColor={white ? '#e0ebff' : '#3d4761'} />
          </linearGradient>
        </defs>
      )}
      {type === 'p' && orbital && (
        <>
          <path d="M43 40H57C57 52 62 66 73 74Q81 79 81 85V91H19V85Q19 79 27 74C38 66 43 52 43 40Z" />
          <path
            stroke="none"
            fill={shadow}
            d="M52 45H56Q58 66 73 76Q80 79 79 89H69Q71 84 64 78Q54 69 52 45Z"
          />
          <circle cx="50" cy="28" r="14.5" />
          <path d="M29 50 41 40H59L71 50Z" />
          <path d="M40 24Q42 19 47 19" fill="none" stroke={glint} strokeWidth="2.7" />
          <path d="M21 84H79" stroke={cut} strokeWidth="2.4" />
        </>
      )}
      {type === 'r' && (
        <>
          <path d="M18 13H31V25H43V13H57V25H69V13H82V35L71 44V66L77 73H23L29 66V44L18 35Z" />
          <path stroke="none" fill={shadow} d="M73 15H80V34L69 43V66L73 71H56V43L63 35H20V30H73Z" />
          <path stroke={cut} strokeWidth="3" d="M19 35H81M29 44H71M30 66H70" />
          <path stroke={glint} strokeWidth="3" d="M35 49V59" />
          {foot}
        </>
      )}
      {type === 'b' && (
        <>
          <circle cx="50" cy="14" r="8" />
          <path d="M50 21C40 27 25 39 25 50Q25 59 36 66H64Q75 59 75 50C75 39 60 27 50 21Z" />
          <path
            fill={shadow}
            stroke="none"
            d="M53 25Q72 40 73 50Q72 60 62 64H37L31 58Q53 60 59 51Q67 42 53 25Z"
          />
          <path d="M64 33 49 49" stroke={cut} strokeWidth="5.8" />
          <path fill="none" d="M34 48Q35 42 42 36" stroke={glint} strokeWidth="3" />
          {foot}
          {collar}
        </>
      )}
      {type === 'n' && orbital && (
        <>
          <path d="M20 91C20 74 25 65 42 54L29 53L18 62L9 54L14 49L8 48L10 39L33 23L46 20L51 7L59 19Q81 25 83 59L82 78L86 91Z" />
          <path fill={shadow} stroke="none" d="M55 20Q84 29 80 73L84 89H67C74 60 72 39 55 20Z" />
          <path fill={shadow} stroke="none" d="M22 89Q22 69 41 56L54 50Q35 68 34 89Z" />
          <path strokeWidth="3.6" d="M30 53Q53 56 57 41M14 49 22 47" fill="none" />
          <path fill={white ? ink : '#cadfff'} stroke="none" d="M29 35 41 29 40 35 33 37Z" />
          <path d="M58 26Q72 37 72 54" stroke={glint} strokeWidth="3" fill="none" />
          <path d="M23 84H82" strokeWidth="2.4" />
        </>
      )}
      {type === 'q' && (
        <>
          <path d="M29 65 12 32Q26 46 33 45L30 20Q41 40 44 40L50 14L56 40Q60 40 70 20L67 45Q74 46 88 32L71 65Z" />
          <path fill={shadow} stroke="none" d="M83 39 70 63H31L28 56Q62 62 69 46Z" />
          <path fill="none" stroke={cut} strokeWidth="3" d="M26 58Q50 53 74 58" />
          {[
            [11, 30],
            [29, 18],
            [50, 12],
            [71, 18],
            [89, 30],
          ].map(([cx, cy]) => (
            <g key={cx}>
              <circle cx={cx} cy={cy} r="6" strokeWidth="3.4" />
              <circle cx={cx - 1.3} cy={cy - 1.4} r="2.4" stroke="none" fill={glint} />
            </g>
          ))}
          {foot}
          {collar}
        </>
      )}
      {type === 'k' && (
        <>
          <path d="M45 30V21H36V12H45V4H55V12H64V21H55V30Z" />
          <path d="M50 24C64 24 66 36 60 44C79 24 98 44 80 58L69 68H31L20 58C2 44 21 24 40 44C34 36 36 24 50 24Z" />
          <path
            fill={shadow}
            stroke="none"
            d="M63 45Q78 30 85 46Q87 53 68 66H32L26 60Q44 54 64 59Q83 42 63 45M50 26Q67 26 57 44L50 54Q56 35 50 26"
          />
          <path
            stroke={cut}
            strokeWidth="3.6"
            fill="none"
            d="M40 44Q47 49 50 58Q53 49 60 44M24 61Q50 55 76 61"
          />
          <path stroke={glint} strokeWidth="3.2" fill="none" d="M21 48Q21 41 29 42" />
          {foot}
          {collar}
        </>
      )}
      {type === 'w' && (
        <>
          <path d="M22 69 47 10 77 22 59 27 78 69Z" />
          <path fill={white ? ink : '#fff'} stroke="none" d="m49 30 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" />
          {foot}
        </>
      )}
      {type === 'd' && (
        <>
          <path d="M14 54 39 24 30 9 58 21 76 8 71 27 89 21 75 40 88 43 72 55 76 70 29 70 53 50 46 41 27 62Z" />
          <circle cx="46" cy="31" r="4" fill={white ? ink : '#fff'} />
          {foot}
        </>
      )}
    </svg>
  )
})

// A common curved plinth and side light keep the silhouettes consistent at small sizes.
function StandardPiece({ type, color }: { type: string; color: Color }) {
  const white = color === 'w'
  const body = white ? '#fffef7' : '#5d5959'
  const shade = white ? '#cfcdc8' : '#403d3e'
  const light = white ? '#ffffff' : '#928d8d'
  const ink = white ? '#302f2d' : '#242223'
  const base = (
    <>
      <path d="M20 90V84Q20 77 28 75Q50 71 72 75Q80 77 80 84V90Z" />
      <path stroke="none" fill={shade} d="M65 75Q79 76 79 84V89H21V87H74V83Q74 78 65 75Z" />
      <path stroke="none" fill={light} d="M23 82Q25 75 50 75Q65 75 72 78Q37 77 23 82Z" />
    </>
  )
  return (
    <svg
      className="piece standard"
      data-piece={type}
      viewBox="0 0 100 100"
      aria-hidden="true"
      fill={body}
      stroke={ink}
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {type === 'p' ? (
        <>
          <path d="M42 51H58Q58 65 71 73Q77 78 77 90H23Q23 78 29 73Q42 65 42 51Z" />
          <path fill={shade} stroke="none" d="M44 53H57Q58 65 70 74L74 80Q55 72 51 56H44Z" />
          <path fill={light} stroke="none" d="M26 86Q26 78 32 73Q41 67 42 60Q42 70 35 75Q29 78 26 86Z" />
          <path d="M41 45A13.6 13.6 0 1 1 59 45L66 50L64 56H36L34 50Z" />
          <path
            fill={shade}
            stroke="none"
            d="M54 23C65 33 58 44 51 45L57 50L56 55H63L64 51L56 45Q69 32 54 23Z"
          />
          <path fill={light} stroke="none" d="M39 36Q37 25 48 23Q41 27 39 36ZM36 51L43 46L40 54H37Z" />
        </>
      ) : (
        <>
          {type === 'r' && (
            <>
              <path d="M29 78L33 35H67L71 78Z" />
              <path stroke="none" fill={shade} d="M34 39L66 38L70 76H63C62 46 55 42 34 39Z" />
              <path d="M24 17Q29 14 35 15L37 25H43L44 13Q50 12 56 13L57 25H63L65 15Q71 14 76 17L75 31Q74 39 67 39Q50 37 33 39Q26 39 25 31Z" />
              <path fill={shade} stroke="none" d="M71 17L75 18L73 32Q72 39 66 38L34 37L65 35Q70 34 71 17Z" />
              <path fill={light} stroke="none" d="M26 18L31 16L28 33Z" />
            </>
          )}
          {type === 'n' && (
            <>
              <path d="M29 77C30 62 51 59 50 45Q44 52 35 51L29 58Q26 61 18 58L12 55Q9 52 12 47L24 31Q26 23 33 19L35 10Q36 6 40 9L46 15Q63 17 72 29Q84 45 74 77Z" />
              <path
                fill={shade}
                stroke="none"
                d="M46 16Q89 23 73 75H55C71 55 78 31 46 16ZM15 55L29 51Q38 45 42 42L50 34Q56 49 43 54L50 44Q44 49 34 50L28 57Q26 60 15 55Z"
              />
              <path d="M32 33Q35 24 42 27Q43 32 32 33Z" stroke="none" fill={ink} />
              <path
                d="M15 48Q28 33 28 28L36 20L37 12L40 16L38 22L30 29Q28 38 15 48Z"
                stroke="none"
                fill={light}
              />
            </>
          )}
          {type === 'b' && (
            <>
              <path d="M34 76C18 59 26 37 43 20A7.8 7.8 0 1 1 56 15Q44 30 45 51H52Q52 34 60 23C77 39 81 60 66 76Z" />
              <path fill={shade} stroke="none" d="M61 26C76 42 79 60 65 75H37Q77 66 61 26Z" />
              <path fill={light} stroke="none" d="M30 62Q22 46 44 23Q30 42 30 62ZM45 16Q43 10 50 9Z" />
            </>
          )}
          {type === 'q' && (
            <>
              <path d="M30 77L16 43A8.2 8.2 0 1 1 25 39L34 49L32 24A8.2 8.2 0 1 1 41 22L50 45L59 22A8.2 8.2 0 1 1 68 24L66 49L75 39A8.2 8.2 0 1 1 84 43L70 77Z" />
              <path
                fill={shade}
                stroke="none"
                d="M88 32Q92 40 83 42L69 76H31C59 72 71 66 82 41Q88 39 88 32ZM39 10Q45 16 39 21L48 42L36 21Q42 17 39 10ZM67 10Q73 17 66 23L65 47L63 22Q70 17 67 10Z"
              />
              <path
                fill={light}
                stroke="none"
                d="M13 36Q11 29 18 29ZM30 17Q28 10 35 10ZM58 17Q57 10 64 10ZM77 36Q76 29 83 29Z"
              />
            </>
          )}
          {type === 'k' && (
            <>
              <path
                fillRule="evenodd"
                d="M30 77L16 61C-1 39 20 17 42 29L44 21H37V12H45V5H55V12H63V21H56L58 29C80 17 101 39 84 61L70 77ZM42 59V45C31 36 22 44 31 53L37 59ZM58 59H63L69 53C78 44 69 36 58 45Z"
              />
              <path
                fill={shade}
                stroke="none"
                d="M75 27C94 31 94 48 82 61L69 75H58Q99 43 75 27ZM47 8H53V12H47Z"
              />
              <path fill={light} stroke="none" d="M14 51Q9 30 30 28Q14 32 14 51ZM39 15H47V18H39Z" />
            </>
          )}
          {base}
        </>
      )}
    </svg>
  )
}
