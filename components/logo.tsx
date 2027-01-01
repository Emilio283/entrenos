export const counter = "M3 0H13Q16 0 16 3V7H0V3Q0 0 3 0M5 5V7H10V2H7ZM0 8H16V13Q16 16 13 16H3Q0 16 0 13ZM7 8V12H5V14H12V12H10V8Z";

export function Logo({ size = 52, color = "currentColor" }: { size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    <path fill={color} fillRule="evenodd" d={counter} />
  </svg>;
}
