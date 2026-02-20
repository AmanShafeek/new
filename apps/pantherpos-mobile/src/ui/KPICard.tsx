import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './Card';

type KPICardProps = {
    icon: any;
    value: string | number;
    label: string;
    sub?: string;
    accentColor?: string;
    gradient?: [string, string];
    onPress?: () => void;
    className?: string;
    variant?: 'default' | 'warning' | 'danger' | 'success';
};

export const KPICard = memo(({
    icon,
    value,
    label,
    sub,
    accentColor = '#10b981',
    onPress,
    className,
    variant
}: KPICardProps) => {

    const variantColors: Record<string, string> = {
        warning: '#fbbf24', // Amber 400
        danger: '#f43f5e',  // Rose 500
        success: '#10b981', // Emerald 500
        default: '#64748b'  // Slate 500
    };

    const activeAccent = variant && variant !== 'default' ? variantColors[variant] : accentColor;
    const Wrapper = onPress ? Pressable : View;

    return (
        <Wrapper onPress={onPress} className={`min-w-[150px] flex-1 ${onPress ? 'active:opacity-90 active:scale-95' : ''} transition-all ${className || ''}`}>
            <Card variant="default" padding={false} className="h-full bg-surface border-border/40">
                <View className="p-5 h-full justify-between">
                    <View className="flex-row justify-between items-start">
                        <LinearGradient
                            colors={[activeAccent, activeAccent]} // Can be gradient if we want, for now solid is clean
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            className="w-10 h-10 rounded-[14px] items-center justify-center shadow-lg shadow-black/10"
                            style={{ opacity: 0.9 }}
                        >
                            <Ionicons name={icon} size={20} color="white" />
                        </LinearGradient>
                    </View>
                    <View className="mt-5">
                        <Text className="text-[26px] font-black text-slate-900 dark:text-white tracking-tight tabular-nums" numberOfLines={1}>
                            {value}
                        </Text>
                        <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                            {label}
                        </Text>
                        {sub && (
                            <View className="flex-row items-center mt-3 bg-slate-50 self-start px-2 py-1 rounded-md border border-slate-100">
                                <Ionicons name="trending-up" size={12} color={activeAccent} />
                                <Text className="text-[10px] text-slate-500 font-bold ml-1.5">{sub}</Text>
                            </View>
                        )}
                    </View>
                </View>
            </Card>
        </Wrapper>
    );
});
