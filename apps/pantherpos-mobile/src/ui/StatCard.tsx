import { Text, View, ViewStyle } from 'react-native';

/**
 * KPI stat card matching desktop's:
 *   bg-surface/50 rounded-xl p-6 h-40 border border-border
 */
export function StatCard({
  label,
  value,
  icon,
  accentColor,
  style,
  className,
}: {
  label: string;
  value: string;
  icon?: string;
  accentColor?: string;
  style?: ViewStyle;
  className?: string; // Support className prop
}) {
  return (
    <View
      className={`bg-surface rounded-2xl border border-border p-4 min-h-[110px] justify-between ${className || ''}`}
      style={style}
    >
      {/* Icon badge */}
      <View
        className="w-9 h-9 rounded-lg items-center justify-center mb-2"
        style={{ backgroundColor: accentColor ? `${accentColor}18` : undefined }}
      >
        <Text className="text-lg font-bold" style={{ color: accentColor }}>{icon || '●'}</Text>
      </View>
      {/* Value */}
      <Text className="text-2xl font-bold text-text-main tracking-tighter" numberOfLines={1}>
        {value}
      </Text>
      {/* Label */}
      <Text className="text-[11px] font-bold text-text-muted uppercase tracking-widest mt-1">{label}</Text>
    </View>
  );
}
