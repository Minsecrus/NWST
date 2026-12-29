/** 梧桐叶：掌状五裂，边缘光滑。校徽、开物社和站点图标共用，画在 96×96 里 */
export const LEAF = 'M48 6C54 14 60 22 58 38C66 30 76 24 88 24C88 36 82 46 72 52C78 54 82 60 84 68C72 74 56 74 48 62C40 74 24 74 12 68C14 60 18 54 24 52C14 46 8 36 8 24C20 24 30 30 38 38C36 22 42 14 48 6z'

/** 校徽：圆环里一片梧桐叶。颜色跟随文字，--vein 是叶脉的颜色。 */
export function Emblem({ size = 48, ring = true }: { size?: number; ring?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      {ring && (
        <>
          <circle cx="48" cy="48" r="46" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="48" cy="48" r="40.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </>
      )}
      <g transform={ring ? 'translate(16 17) scale(.667)' : undefined}>
        <path d={LEAF} fill="currentColor" />
        <path d="M48 62V22M48 62 75 34M48 62 21 34M48 62l25 5M48 62l-25 5" fill="none" stroke="var(--vein, #1b4f8c)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M48 62c0 10 1 20 4 29" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  )
}
