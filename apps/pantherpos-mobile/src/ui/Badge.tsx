import React, { memo } from 'react';
import { Text, View } from 'react-native';

type Variant = 'primary' | 'danger' | 'warning' | 'info' | 'muted' | 'purple' | 'success';

export const Badge = memo(({
  children,
  label,
  variant = 'primary',
  className,
}: {
  children?: string;
  label?: string;
  variant?: Variant;
  className?: string;
}) => {
  const bgClasses: Record<Variant, string> = {
    primary: "bg-primary/10 border border-primary/20",
    danger: "bg-danger/10 border border-danger/20",
    warning: "bg-warning/10 border border-warning/20",
    info: "bg-info/10 border border-info/20",
    muted: "bg-slate-100 border border-slate-200",
    purple: "bg-purple/10 border border-purple/20",
    success: "bg-primary",
  };

  const textClasses: Record<Variant, string> = {
    primary: "text-primary",
    danger: "text-danger",
    warning: "text-warning",
    info: "text-info",
    muted: "text-slate-500",
    purple: "text-purple",
    success: "text-white",
  };

  return (
    <View className={`px-3 py-1 rounded-full self-start ${bgClasses[variant]} ${className || ''}`}>
      <Text className={`text-[10px] font-black uppercase tracking-[1.2px] ${textClasses[variant]}`}>
        {label || children}
      </Text>
    </View>
  );
});
