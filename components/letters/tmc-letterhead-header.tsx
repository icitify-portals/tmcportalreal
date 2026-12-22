import {
    getJurisdictionTheme,
    TMC_GREEN_HEX,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"

interface TmcLetterheadHeaderProps {
    letterhead: Pick<
        LetterheadProfile,
        | "jurisdictionType"
        | "displayTitle"
        | "bismillahText"
        | "mottoText"
        | "addressLine1"
        | "addressLine2"
        | "phoneNumbers"
    >
    compact?: boolean
}

/**
 * Exact 3-column TMC Letterhead Header matching the official jurisdiction templates:
 * - Left: Official TMC Crest Logo
 * - Center: Bismillah -> THE MUSLIM CONGRESS (Green) -> Jurisdiction Title (Level Color)
 *           -> Motto (Bold Italic) -> Address -> Phone Numbers
 * - Right: Patterned TMC Lattice Monogram framed in the Level Color
 * - Bottom: Solid TMC Green full-width divider bar
 */
export function TmcLetterheadHeader({ letterhead, compact = false }: TmcLetterheadHeaderProps) {
    const theme = getJurisdictionTheme(letterhead.jurisdictionType)

    return (
        <div className="w-full select-none">
            <div
                className={`grid grid-cols-[68px_1fr_72px] sm:grid-cols-[88px_1fr_92px] items-center gap-2 sm:gap-3 ${
                    compact ? "pb-2" : "pb-2.5"
                }`}
            >
                {/* Left: TMC Crest Logo */}
                <div className="flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src="/images/logo.png"
                        alt="TMC Crest"
                        className={compact ? "w-14 h-14 object-contain" : "w-16 h-16 sm:w-20 sm:h-20 object-contain"}
                    />
                </div>

                {/* Center: Official Typography Stack */}
                <div className="text-center leading-tight min-w-0">
                    <p
                        className={`font-serif font-bold text-slate-900 ${
                            compact ? "text-[9px]" : "text-[10px] sm:text-xs"
                        }`}
                    >
                        {letterhead.bismillahText || "In the name of Allah, The Beneficent, The Merciful"}
                    </p>

                    <h1
                        className={`font-serif font-black tracking-tight uppercase leading-none mt-0.5 ${
                            compact ? "text-base sm:text-lg" : "text-lg sm:text-[26px]"
                        }`}
                        style={{ color: TMC_GREEN_HEX }}
                    >
                        THE MUSLIM CONGRESS
                    </h1>

                    <h2
                        className={`font-serif font-extrabold uppercase tracking-wide mt-0.5 ${
                            compact ? "text-xs sm:text-sm" : "text-sm sm:text-[17px]"
                        }`}
                        style={{ color: theme.accentHex }}
                    >
                        {letterhead.displayTitle || theme.sampleTitle}
                    </h2>

                    <p
                        className={`font-serif font-bold italic text-slate-900 mt-0.5 ${
                            compact ? "text-[9.5px]" : "text-[11px] sm:text-xs"
                        }`}
                    >
                        {letterhead.mottoText || "Motto: Intansurullah Yansur'kum"}
                    </p>

                    {letterhead.addressLine1 && (
                        <p
                            className={`font-serif text-slate-800 mt-0.5 leading-snug ${
                                compact ? "text-[8px]" : "text-[9.5px] sm:text-[10.5px]"
                            }`}
                        >
                            {letterhead.addressLine1}
                        </p>
                    )}

                    {(letterhead.addressLine2 || letterhead.phoneNumbers) && (
                        <p
                            className={`font-serif font-semibold text-slate-900 leading-snug ${
                                compact ? "text-[8px]" : "text-[9.5px] sm:text-[10.5px]"
                            }`}
                        >
                            {[
                                letterhead.addressLine2,
                                letterhead.phoneNumbers ? `${letterhead.addressLine2 ? "Tel: " : ""}${letterhead.phoneNumbers}` : "",
                            ]
                                .filter(Boolean)
                                .join("  ")}
                        </p>
                    )}
                </div>

                {/* Right: Patterned TMC Lattice Monogram Box framed in Jurisdiction Color */}
                <div className="flex items-center justify-center">
                    <svg
                        viewBox="0 0 120 110"
                        className={compact ? "w-14 h-13" : "w-16 h-15 sm:w-[86px] sm:h-[78px]"}
                        aria-label="TMC Monogram"
                    >
                        <defs>
                            <pattern
                                id={`tmcLattice-${theme.type}`}
                                width="10"
                                height="10"
                                patternUnits="userSpaceOnUse"
                            >
                                <path
                                    d="M 0 0 L 10 10 M 10 0 L 0 10"
                                    stroke="#008C5A"
                                    strokeWidth="1.4"
                                    strokeOpacity="0.72"
                                />
                            </pattern>
                        </defs>
                        <rect
                            x="2"
                            y="2"
                            width="116"
                            height="106"
                            fill="#ffffff"
                            stroke={theme.accentHex}
                            strokeWidth="3.5"
                        />
                        <rect
                            x="7"
                            y="7"
                            width="106"
                            height="96"
                            fill={`url(#tmcLattice-${theme.type})`}
                            stroke="#008C5A"
                            strokeWidth="1.2"
                        />
                        <text
                            x="60"
                            y="74"
                            textAnchor="middle"
                            fontFamily="Arial Black, Impact, Helvetica, sans-serif"
                            fontWeight="900"
                            fontSize="50"
                            letterSpacing="-2"
                            fill="#ffffff"
                            stroke="#006B44"
                            strokeWidth="2.6"
                            paintOrder="stroke"
                        >
                            tmc
                        </text>
                    </svg>
                </div>
            </div>

            {/* Solid TMC Green Bottom Rule */}
            <div className="w-full h-[3.5px] rounded-full" style={{ backgroundColor: TMC_GREEN_HEX }} />
        </div>
    )
}
