import { cn } from "@/lib/cn";

export interface FoshoLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

const iconSizeMap = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-10 w-10",
};

const textSizeMap = {
  sm: "text-[18px]",
  md: "text-[20px]",
  lg: "text-[24px]",
};

export function FoshoLogo({
  size = "sm",
  showWordmark = true,
  className,
}: FoshoLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSizeMap[size], "shrink-0 drop-shadow-[0_2px_6px_rgba(49,130,246,0.28)]")}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="fosho-grad" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4D9AFF" />
            <stop offset="55%" stopColor="#3182F6" />
            <stop offset="100%" stopColor="#1B64DA" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#fosho-grad)" />
        {/* Stylized geometric F + upward growth spark */}
        <path
          d="M11.5 25.5V12.2C11.5 11.26 12.26 10.5 13.2 10.5H24.5"
          stroke="white"
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 18.2H20.8"
          stroke="white"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <circle cx="24.8" cy="18.2" r="2.2" fill="#8CE9C8" />
      </svg>

      {showWordmark && (
        <span
          className={cn(
            "font-extrabold tracking-[-0.035em] text-primary leading-none",
            textSizeMap[size]
          )}
        >
          fosho
        </span>
      )}
    </div>
  );
}
