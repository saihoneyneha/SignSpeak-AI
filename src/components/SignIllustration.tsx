import React from 'react';

interface SignIllustrationProps {
  signId: string;
  accentColor: string;
  className?: string;
}

/**
 * Clean vector visual cues representing handshape and motion path for each ASL sign.
 */
export const SignIllustration: React.FC<SignIllustrationProps> = ({
  signId,
  accentColor,
  className = 'w-full h-36',
}) => {
  return (
    <svg
      viewBox="0 0 220 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`glow-${signId}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
        <marker
          id={`arrow-${signId}`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={accentColor} />
        </marker>
      </defs>

      <rect width="220" height="128" rx="14" fill={`url(#glow-${signId})`} />

      {/* Subtle silhouette head/shoulders context */}
      <g opacity="0.28" stroke="currentColor" strokeWidth="1.5" className="text-slate-400 dark:text-slate-500">
        <circle cx="110" cy="36" r="15" />
        <path d="M 74 114 C 74 82, 88 64, 110 64 C 132 64, 146 82, 146 114" strokeLinecap="round" />
      </g>

      {signId === 'hello' && (
        <g>
          {/* Open hand near temple sweeping outward */}
          <path
            d="M 122 30 C 145 20, 168 24, 184 36"
            stroke={accentColor}
            strokeWidth="2.8"
            strokeDasharray="5 4"
            strokeLinecap="round"
            markerEnd={`url(#arrow-${signId})`}
          />
          <g transform="translate(115, 22) rotate(12)">
            <rect x="0" y="10" width="22" height="26" rx="8" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2.2" />
            <path d="M 4 12 V 0 M 9 10 V -3 M 14 10 V -2 M 19 12 V 2" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <text x="150" y="64" fill={accentColor} fontSize="10" fontWeight="700">SALUTE OUT</text>
        </g>
      )}

      {signId === 'thank_you' && (
        <g>
          {/* Flat hand from chin moving forward & down */}
          <path
            d="M 118 52 C 134 62, 152 72, 174 80"
            stroke={accentColor}
            strokeWidth="2.8"
            strokeDasharray="5 4"
            strokeLinecap="round"
            markerEnd={`url(#arrow-${signId})`}
          />
          <g transform="translate(108, 44) rotate(-25)">
            <rect x="0" y="4" width="26" height="12" rx="6" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2.2" />
            <path d="M 6 6 H 20 M 6 10 H 18" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          </g>
          <circle cx="112" cy="48" r="3" fill={accentColor} />
          <text x="136" y="102" fill={accentColor} fontSize="10" fontWeight="700">CHIN → FORWARD</text>
        </g>
      )}

      {signId === 'yes' && (
        <g>
          {/* Nodding fist */}
          <path
            d="M 148 56 C 156 64, 156 80, 148 88"
            stroke={accentColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            markerStart={`url(#arrow-${signId})`}
            markerEnd={`url(#arrow-${signId})`}
          />
          <g transform="translate(108, 56)">
            <rect x="0" y="0" width="30" height="28" rx="10" fill={accentColor} fillOpacity="0.28" stroke={accentColor} strokeWidth="2.3" />
            <path d="M 7 6 H 23 M 5 14 H 25" stroke={accentColor} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          </g>
          <text x="86" y="106" fill={accentColor} fontSize="10" fontWeight="700">WRIST NOD FIST</text>
        </g>
      )}

      {signId === 'no' && (
        <g>
          {/* Beak fingers snapping against thumb */}
          <g transform="translate(96, 48)">
            <path d="M 8 24 C 18 10, 32 8, 44 16" stroke={accentColor} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M 8 26 C 18 20, 30 18, 44 20" stroke={accentColor} strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
            <path d="M 8 34 C 20 38, 32 34, 44 24" stroke={accentColor} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="46" cy="20" r="4" fill={accentColor} fillOpacity="0.35" stroke={accentColor} strokeWidth="1.8" />
          </g>
          <path
            d="M 146 54 V 64 M 146 84 V 74"
            stroke={accentColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            markerEnd={`url(#arrow-${signId})`}
          />
          <text x="80" y="108" fill={accentColor} fontSize="10" fontWeight="700">TAP 2 FINGERS + THUMB</text>
        </g>
      )}

      {signId === 'i_love_you' && (
        <g transform="translate(92, 26)">
          {/* Classic ILY handshape: thumb, index, pinky extended */}
          <rect x="8" y="34" width="28" height="32" rx="9" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2.3" />
          {/* Thumb */}
          <path d="M 10 48 L -10 38" stroke={accentColor} strokeWidth="4" strokeLinecap="round" />
          {/* Index */}
          <path d="M 14 34 L 14 4" stroke={accentColor} strokeWidth="4" strokeLinecap="round" />
          {/* Pinky */}
          <path d="M 32 34 L 36 8" stroke={accentColor} strokeWidth="4" strokeLinecap="round" />
          {/* Curled middle + ring */}
          <rect x="17" y="32" width="12" height="14" rx="4" fill={accentColor} fillOpacity="0.55" />
          <text x="-8" y="88" fill={accentColor} fontSize="10" fontWeight="700">I · L · Y  HOLD STEADY</text>
        </g>
      )}

      {signId === 'how_are_you' && (
        <g>
          {/* Two curved hands rolling out + point forward */}
          <path
            d="M 88 76 C 72 64, 72 52, 86 48"
            stroke={accentColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            markerEnd={`url(#arrow-${signId})`}
          />
          <path
            d="M 132 76 C 148 64, 148 52, 134 48"
            stroke={accentColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            markerEnd={`url(#arrow-${signId})`}
          />
          <rect x="82" y="68" width="22" height="16" rx="7" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2" />
          <rect x="116" y="68" width="22" height="16" rx="7" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2" />
          <path d="M 164 60 H 192" stroke={accentColor} strokeWidth="2.8" strokeDasharray="4 3" markerEnd={`url(#arrow-${signId})`} />
          <text x="64" y="108" fill={accentColor} fontSize="10" fontWeight="700">ROLL OUT + POINT FORWARD</text>
        </g>
      )}

      {signId === 'i_am_fine' && (
        <g>
          {/* Open 5 hand thumb tapping chest */}
          <g transform="translate(102, 54)">
            <rect x="14" y="10" width="20" height="24" rx="7" fill={accentColor} fillOpacity="0.25" stroke={accentColor} strokeWidth="2.2" />
            <path d="M 14 22 L 0 22" stroke={accentColor} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M 17 10 V -4 M 22 9 V -6 M 27 9 V -5 M 32 11 V -2" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <circle cx="98" cy="76" r="4" fill={accentColor} />
          <circle cx="98" cy="76" r="8" stroke={accentColor} strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="72" y="110" fill={accentColor} fontSize="10" fontWeight="700">5-HAND THUMB ON CHEST</text>
        </g>
      )}

      {signId === 'i_am_hungry' && (
        <g>
          {/* C hand sliding downward on chest */}
          <path
            d="M 110 56 V 96"
            stroke={accentColor}
            strokeWidth="2.8"
            strokeDasharray="4 3"
            markerEnd={`url(#arrow-${signId})`}
          />
          <path
            d="M 102 60 C 86 62, 86 80, 102 82"
            stroke={accentColor}
            strokeWidth="4.2"
            strokeLinecap="round"
            fill="none"
          />
          <text x="64" y="114" fill={accentColor} fontSize="10" fontWeight="700">&quot;C&quot; HAND DOWN CHEST</text>
        </g>
      )}

      {signId === 'what_are_you_doing' && (
        <g>
          {/* Two hands oscillating horizontally */}
          <path
            d="M 62 74 H 90 M 130 74 H 158"
            stroke={accentColor}
            strokeWidth="2.4"
            strokeDasharray="4 3"
            markerStart={`url(#arrow-${signId})`}
            markerEnd={`url(#arrow-${signId})`}
          />
          <rect x="78" y="56" width="22" height="14" rx="6" fill={accentColor} fillOpacity="0.28" stroke={accentColor} strokeWidth="2" />
          <rect x="120" y="56" width="22" height="14" rx="6" fill={accentColor} fillOpacity="0.28" stroke={accentColor} strokeWidth="2" />
          <text x="68" y="108" fill={accentColor} fontSize="10" fontWeight="700">BOTH HANDS SIDE-TO-SIDE</text>
        </g>
      )}

      {signId === 'i_am_studying' && (
        <g>
          {/* Non-dominant flat palm book + dominant wiggling fingers above */}
          <rect x="72" y="80" width="76" height="12" rx="6" fill={accentColor} fillOpacity="0.22" stroke={accentColor} strokeWidth="2.2" />
          <g transform="translate(96, 40)">
            <rect x="4" y="0" width="22" height="18" rx="6" fill={accentColor} fillOpacity="0.3" stroke={accentColor} strokeWidth="2" />
            <path d="M 8 18 V 32 M 13 18 V 34 M 18 18 V 33 M 23 18 V 30" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <path
            d="M 86 64 C 82 68, 82 72, 86 76 M 136 64 C 140 68, 140 72, 136 76"
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <text x="66" y="114" fill={accentColor} fontSize="10" fontWeight="700">FINGERS READ OPEN PALM</text>
        </g>
      )}
    </svg>
  );
};
