import { useEffect, useRef } from 'react';
import { Animated, Text, View, ViewStyle, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export type ToastType = 'success' | 'error' | 'info';

type ToastProps = {
    visible: boolean;
    message: string | null;
    type?: ToastType;
    onDismiss?: () => void;
    position?: 'top' | 'bottom';
    topOffset?: number;
    duration?: number;
    style?: ViewStyle;
};

export function Toast({
    visible,
    message,
    type = 'info',
    onDismiss,
    position = 'top',
    topOffset = 0,
    duration = 3000,
    style,
}: ToastProps) {
    const insets = useSafeAreaInsets();
    const opacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(position === 'top' ? -20 : 20)).current;

    useEffect(() => {
        if (visible && message) {
            Animated.parallel([
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.spring(translateY, {
                    toValue: 0,
                    useNativeDriver: true,
                    bounciness: 5,
                }),
            ]).start();

            if (duration > 0 && onDismiss) {
                const timer = setTimeout(() => {
                    hide();
                }, duration);
                return () => clearTimeout(timer);
            }
        } else {
            hide();
        }
    }, [visible, message]);

    const hide = () => {
        Animated.parallel([
            Animated.timing(opacity, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }),
            Animated.timing(translateY, {
                toValue: position === 'top' ? -20 : 20,
                duration: 200,
                useNativeDriver: true,
            }),
        ]).start(() => {
            if (onDismiss && visible) onDismiss();
        });
    };

    if (!visible && (opacity as any)._value === 0) return null;

    const bgColors = {
        success: 'bg-primary',
        error: 'bg-danger',
        info: 'bg-slate-800',
    };

    const icons = {
        success: 'checkmark-circle' as const,
        error: 'alert-circle' as const,
        info: 'information-circle' as const,
    };

    const baseStyle: ViewStyle = position === 'top'
        ? { top: insets.top + 10 + topOffset }
        : { bottom: insets.bottom + 60 }; // Added clearance for bottom tabs/buttons

    return (
        <Animated.View
            style={[
                {
                    position: 'absolute',
                    left: 20,
                    right: 20,
                    zIndex: 9999,
                    opacity,
                    transform: [{ translateY }],
                },
                baseStyle,
                style,
            ]}
            pointerEvents={visible ? 'auto' : 'none'}
        >
            <View className={`${bgColors[type]} px-4 py-3 rounded-2xl flex-row items-center gap-3 border border-white/10 shadow-lg shadow-black/20`} style={style}>
                <Ionicons name={icons[type]} size={20} color="white" />
                <Text className="flex-1 text-white font-semibold text-[14px] leading-5">
                    {message}
                </Text>
                {onDismiss && (
                    <Pressable onPress={hide} hitSlop={10}>
                        <Ionicons name="close" size={18} color="rgba(255,255,255,0.6)" />
                    </Pressable>
                )}
            </View>
        </Animated.View>
    );
}
