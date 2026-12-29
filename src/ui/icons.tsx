const I = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)
export const Back = () => <I d="M15 5l-7 7 7 7" />
export const Forward = () => <I d="M9 5l7 7-7 7" />
export const Reload = () => <I d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6" />
export const Camera = () => <I d="M4 8h3l1.8-3h6.4L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" />
export const Clips = () => <I d="M8 4h11v13H8zM5 7v13h11" />
export const Chat = () => <I d="M4 5h16v11H10l-4 4v-4H4z" />
export const More = () => <I d="M12 5.5v.01M12 12v.01M12 18.5v.01" />
export const Close = ({ size = 14 }: { size?: number }) => <I size={size} d="M6 6l12 12M18 6L6 18" />
export const Plus = () => <I size={16} d="M12 5v14M5 12h14" />
export const Wifi = () => <I size={16} d="M3 9.5a13 13 0 0 1 18 0M6.3 13a8.4 8.4 0 0 1 11.4 0M9.6 16.4a3.8 3.8 0 0 1 4.8 0M12 19.5v.01" />
export const Sound = () => <I size={16} d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
export const Muted = () => <I size={16} d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />
export const Cable = () => <I size={16} d="M4 5h16v10H4zM9 15v4M15 15v4M9 9v2M12 9v2M15 9v2" />
export const Clip = () => <I d="M19 11.5l-7.2 7.2a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-7.9 7.8a1.5 1.5 0 0 1-2.1-2.1l7.1-7.1" />
export const People = () => <I d="M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3 19c.4-3.4 2.7-5 6-5s5.600 1.600 6 5M16 5.200a3 3 0 0 1 0 5.600M17.500 14.300c2 .6 3.200 2.200 3.500 4.700" />
export const Star = ({ full }: { full?: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill={full ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
    <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </svg>
)
export const Search = () => <I size={17} d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20" />
