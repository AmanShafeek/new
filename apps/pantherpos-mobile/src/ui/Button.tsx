import React, { useRef, memo } from 'react';
import { Pressable, Text, ActivityIndicator, Animated, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline' | 'glass';

export const Button = memo(({
  children,
  title,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  className,
  textClassName,
  icon,
}: {
  title?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: Variant;
  className?: string;
  textClassName?: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const variantClasses: Record<Variant, string> = {
    primary: "", // Handled by Gradient
    secondary: "bg-surface border border-border dark:bg-slate-800 dark:border-slate-700",
    danger: "bg-rose-500/10 border border-rose-500/20",
    ghost: "bg-transparent",
    outline: "bg-transparent border-2 border-primary/50",
    glass: "bg-white/10 border border-white/20 backdrop-blur-md",
  };

  const textClasses: Record<Variant, string> = {
    primary: "text-white font-black tracking-wide",
    secondary: "text-slate-800 dark:text-slate-200 font-bold",
    danger: "text-rose-600 font-bold",
    ghost: "text-slate-500 font-bold",
    outline: "text-primary font-black",
    glass: "text-white font-bold",
  };

  const Content = (
    <View className="flex-row items-center justify-center gap-2">
      {loading && <ActivityIndicator color={variant === 'primary' ? 'white' : '#10b981'} size="small" />}
      {!loading && icon}
      {!loading && (title || children) && (
        <Text className={`text-[15px] text-center ${textClasses[variant]} ${textClassName || ''}`}>
          {title || children}
        </Text>
      )}
    </View>
  );

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        className={`${className || ''} ${(disabled || loading) ? 'opacity-60' : ''} ${variant === 'primary' ? 'shadow-lg shadow-emerald-500/40' : ''}`}
      >
        {variant === 'primary' ? (
          <LinearGradient
            colors={['#10b981', '#059669']} // Energetic Emerald
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className={`py-4 px-6 rounded-2xl items-center justify-center`}
          >
            {Content}
          </LinearGradient>
        ) : (
          <View className={`py-4 px-6 rounded-2xl items-center justify-center ${variantClasses[variant]}`}>
            {Content}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
});