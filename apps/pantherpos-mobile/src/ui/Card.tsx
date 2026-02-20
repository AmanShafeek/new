import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

type CardVariant = 'default' | 'elevated' | 'outline' | 'glass' | 'ghost' | 'gradient-border';

export const Card = memo(({
  children,
  className,
  variant = 'default',
  style,
  padding = true,
}: {
  children?: React.ReactNode;
  className?: string;
  variant?: CardVariant;
  style?: any;
  padding?: boolean;
}) => {

  const baseStyle = "rounded-[24px] overflow-hidden";
  const paddingStyle = padding ? "p-5" : "";

  if (variant === 'gradient-border') {
    return (
      <LinearGradient
        colors={['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.02)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradientBorder, style]}
        className={`${baseStyle} ${className || ''}`}
      >
        <View className={`flx-1 bg-surface/95 ${paddingStyle} rounded-[22px] m-[1px]`}>
          {children}
        </View>
      </LinearGradient>
    );
  }

  const variantClasses: Record<CardVariant, string> = {
    default: "bg-surface border border-border/60",
    elevated: "bg-surface shadow-lg shadow-black/5 border border-border/40",
    outline: "bg-transparent border-2 border-border/40",
    glass: "bg-white/10 border border-white/10",
    ghost: "bg-transparent",
    "gradient-border": "", // Handled above
  };

  return (
    <View
      className={`${baseStyle} ${paddingStyle} ${variantClasses[variant]} ${className || ''}`}
      style={style as any}
    >
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  gradientBorder: {
    padding: 1,
  }
});
