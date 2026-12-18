import React from 'react';

interface PowerUpDoc {
  key: string;
  name: string;
  badgeColor: string;
  effect: string;
  logo: React.ReactNode;
}

const POWERUP_DOCS: PowerUpDoc[] = [
  {
    key: 'bomb_up',
    name: 'Thêm Bom (+1)',
    badgeColor: 'border-blue-500/40 bg-blue-500/10',
    effect: 'Tăng số bom đặt cùng lúc thêm +1 (tối đa 6 quả).',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <circle cx="16" cy="20" r="10" fill="#3b82f6" stroke="#93c5fd" strokeWidth="1.5" />
        <rect x="13" y="7" width="6" height="4" rx="1" fill="#fbbf24" />
        <circle cx="18" cy="5" r="2.2" fill="#fef08a" />
        <path d="M26 11v8M22 15h8" stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'fire_up',
    name: 'Tăng Lửa (+1 tầm nổ)',
    badgeColor: 'border-rose-500/40 bg-rose-500/10',
    effect: 'Tăng phạm vi vụ nổ thêm +1 ô mỗi hướng (tối đa 8 ô).',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <path
          d="M18 4c3 5 9 8 9 16a9 9 0 1 1-18 0c0-4 2-7 4-9 0 3 2 4 3 4 0-5 2-8 2-11z"
          fill="#ff4d6d"
        />
        <path
          d="M18 14c2 3 4 5 4 9a4 4 0 1 1-8 0c0-3 2-5 4-9z"
          fill="#fde047"
        />
      </svg>
    ),
  },
  {
    key: 'speed_up',
    name: 'Tăng Tốc (+0.6)',
    badgeColor: 'border-emerald-500/40 bg-emerald-500/10',
    effect: 'Tăng tốc độ di chuyển thêm +0.6 (tối đa 7.2).',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <polygon points="20,4 9,19 17,19 14,32 27,16 19,16" fill="#22c55e" stroke="#fef08a" strokeWidth="1.4" />
      </svg>
    ),
  },
  {
    key: 'shield',
    name: 'Khiên Bảo Vệ (10s)',
    badgeColor: 'border-cyan-500/40 bg-cyan-500/10',
    effect: 'Chặn 1 lần nổ trong 10 giây; vỡ khiên sẽ cho 1.2s bất tử.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <path
          d="M18 5l11 4v8c0 7-5 12-11 14C12 29 7 24 7 17V9l11-4z"
          fill="#06b6d4"
          stroke="#e0f2fe"
          strokeWidth="1.8"
        />
        <polygon points="18,11 22,17 18,23 14,17" fill="#ffffff" />
      </svg>
    ),
  },
  {
    key: 'bomb_kick',
    name: 'Đá Bom',
    badgeColor: 'border-orange-500/40 bg-orange-500/10',
    effect: 'Cho phép đẩy/đá quả bom trượt đi trên bản đồ.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <path d="M8 10h7v10l7 2c2 1 3 3 2 5H8V10z" fill="#f97316" />
        <rect x="7" y="26" width="18" height="3" rx="1" fill="#ffffff" />
        <circle cx="29" cy="22" r="4.5" fill="#475569" stroke="#fef08a" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    key: 'remote_bomb',
    name: 'Kích Nổ Từ Xa (Phím E)',
    badgeColor: 'border-purple-500/40 bg-purple-500/10',
    effect: 'Bom không tự nổ; bấm phím E để kích nổ bất kỳ lúc nào.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <line x1="23" y1="6" x2="23" y2="12" stroke="#e2e8f0" strokeWidth="2" />
        <circle cx="23" cy="5.5" r="2" fill="#fde047" />
        <rect x="11" y="11" width="14" height="20" rx="3" fill="#a855f7" stroke="#e9d5ff" strokeWidth="1.2" />
        <circle cx="18" cy="18" r="3.8" fill="#f43f5e" />
        <rect x="14" y="25" width="8" height="2.2" rx="1" fill="#38bdf8" />
      </svg>
    ),
  },
  {
    key: 'bomb_pass',
    name: 'Đi Xuyên Bom',
    badgeColor: 'border-pink-500/40 bg-pink-500/10',
    effect: 'Cho phép đi xuyên qua các quả bom đã đặt mà không bị kẹt.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <circle cx="16" cy="18" r="9" fill="#ec4899" fillOpacity="0.45" stroke="#fbcfe8" strokeWidth="1.5" strokeDasharray="3 2" />
        <path d="M7 18h18m0 0l-5-5m5 5l-5 5" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'fire_suit',
    name: 'Giáp Chống Lửa (8s)',
    badgeColor: 'border-amber-500/40 bg-amber-500/10',
    effect: 'Miễn nhiễm hoàn toàn với sát thương vụ nổ trong 8 giây.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <path
          d="M11 7l3 3h8l3-3 5 4-3 7-2 12H11L9 18 6 11l5-4z"
          fill="#f59e0b"
          stroke="#fef3c7"
          strokeWidth="1.4"
        />
        <polygon points="18,13 21,18 18,23 15,18" fill="#ef4444" />
      </svg>
    ),
  },
  {
    key: 'slow',
    name: 'Làm Chậm Đối Thủ (6s)',
    badgeColor: 'border-slate-500/40 bg-slate-700/40',
    effect: 'Làm chậm tất cả đối thủ còn sống khác xuống 60% tốc độ trong 6s.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <path d="M13 12a5 5 0 0 1 10 0" fill="none" stroke="#94a3b8" strokeWidth="2.4" />
        <circle cx="18" cy="21" r="9.5" fill="#475569" stroke="#94a3b8" strokeWidth="1.4" />
        <path d="M18 16v9m0 0l-3.5-3.5M18 25l3.5-3.5" stroke="#c084fc" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'extra_life',
    name: 'Thêm Mạng (+1)',
    badgeColor: 'border-emerald-400/40 bg-rose-500/10',
    effect: 'Cộng +1 mạng sống (tối đa 3); mất 1 mạng sẽ có 2s bất tử.',
    logo: (
      <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0">
        <ellipse cx="18" cy="20" rx="13" ry="5" fill="none" stroke="#6ee7b7" strokeWidth="1.4" />
        <path
          d="M18 28s-9-5.5-9-12a5.2 5.2 0 0 1 9-3.4A5.2 5.2 0 0 1 27 16c0 6.5-9 12-9 12z"
          fill="#f43f5e"
          stroke="#fecdd3"
          strokeWidth="1.2"
        />
      </svg>
    ),
  },
];

interface Props {
  compact?: boolean;
}

export const PowerUpGuide: React.FC<Props> = ({ compact = false }) => {
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className={compact ? 'text-xs font-semibold uppercase tracking-wider text-slate-300' : 'text-lg font-bold text-slate-100'}>
          {compact ? 'Item trong trận (Power-Ups)' : 'Giải thích Item nhặt được trong trận đấu'}
        </h3>
        {!compact && (
          <span className="text-xs text-slate-400">Rơi ngẫu nhiên (35%) khi phá thùng</span>
        )}
      </div>

      <div className={compact ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5'}>
        {POWERUP_DOCS.map((item) => (
          <div
            key={item.key}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${item.badgeColor}`}
          >
            {item.logo}
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-100 truncate">{item.name}</div>
              <div className="text-[11px] leading-snug text-slate-300">{item.effect}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
