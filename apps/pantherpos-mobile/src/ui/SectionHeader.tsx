import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { useData } from '../store/DataContext';

export const SectionHeader = memo(({
  title,
  subtitle,
  className,
  right,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  right?: React.ReactNode;
}) => {
  const { isOnline } = useData();

  return (
    <View className={`flex-row items-center px-6 pt-6 pb-2 mb-2 ${className || ''}`}>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-[34px] font-black text-slate-900 tracking-tighter leading-tight">
            {title}
          </Text>
          {!isOnline && (
            <View className="bg-rose-500 px-2 py-0.5 rounded-full">
              <Text className="text-[10px] font-black text-white uppercase tracking-widest">Offline</Text>
            </View>
          )}
        </View>
        {subtitle ? (
          <Text className="text-[13px] font-black text-slate-400 uppercase tracking-[2px] mt-1">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
});
