import React, { memo } from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProductRow } from '../store/DataContext';
import { useThemeMode } from '../theme/ThemeProvider';
import { Badge } from '../ui/Badge';

interface ProductGridItemProps {
    item: ProductRow;
    groupName: string;
    onEdit: (item: ProductRow) => void;
    onDelete: (id: number) => void;
    style?: any;
}

export const ProductGridItem = memo(({ item, groupName, onEdit, onDelete, style }: ProductGridItemProps) => {
    const { colors, mode } = useThemeMode();
    const isDark = mode === 'dark';
    const isLow = item.stock <= (item.min_stock_level || 5) && item.stock > 0;
    const isOut = item.stock === 0;

    return (
        <Pressable
            onPress={() => onEdit(item)}
            style={[{
                flex: 1,
                margin: 6,
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderRadius: 16,
                padding: 12,
                borderWidth: 1,
                borderColor: isDark ? '#334155' : '#e2e8f0',
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 4,
                elevation: 2,
            }, style]}
        >
            {/* Icon / Image Placeholder */}
            <View className="items-center mb-3">
                <View className={`w-14 h-14 rounded-full items-center justify-center ${isDark ? 'bg-slate-800' : 'bg-emerald-50'}`}>
                    {item.image ? (
                        <Image source={{ uri: item.image }} className="w-14 h-14 rounded-full" />
                    ) : (
                        <Text className={`text-xl font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                            {item.name.charAt(0).toUpperCase()}
                        </Text>
                    )}
                </View>
            </View>

            {/* Details */}
            <View className="flex-1">
                <Text numberOfLines={2} className={`font-bold text-sm mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {item.name}
                </Text>
                <Text numberOfLines={1} className="text-xs text-slate-500 mb-2 font-mono">
                    {item.barcode || 'No Barcode'}
                </Text>

                <View className="flex-row items-center justify-between mt-auto">
                    <Text className="font-bold text-emerald-500">₹{item.sell_price}</Text>
                    <View className={`px-2 py-0.5 rounded text-[10px] ${isOut ? 'bg-rose-500/10' : isLow ? 'bg-amber-500/10' : 'bg-slate-500/10'}`}>
                        <Text className={`text-[10px] font-bold ${isOut ? 'text-rose-500' : isLow ? 'text-amber-500' : 'text-slate-500'}`}>
                            {item.stock}
                        </Text>
                    </View>
                </View>
            </View>

            {/* Quick Action Button (Absolute) */}
            {/* <Pressable 
        className="absolute top-2 right-2 w-6 h-6 items-center justify-center bg-transparent"
        onPress={() => onDelete(item.id)}
      >
        <Ionicons name="ellipsis-vertical" size={14} color={isDark ? '#94a3b8' : '#94a3b8'} />
      </Pressable> */}
        </Pressable>
    );
});
