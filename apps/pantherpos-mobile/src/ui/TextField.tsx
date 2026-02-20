import React, { ComponentProps, RefObject, useState, memo } from 'react';
import { TextInput, View, Text } from 'react-native';

type Props = ComponentProps<typeof TextInput> & {
  label?: string;
  className?: string;
  inputClassName?: string;
  inputRef?: RefObject<TextInput>;
};

export const TextField = memo((props: Props) => {
  const { label, className, inputClassName, inputRef, ...rest } = props;
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View className={className}>
      {label && (
        <Text className={`text-[11px] font-black mb-2 uppercase tracking-[2px] ${isFocused ? 'text-primary' : 'text-slate-400'}`}>
          {label}
        </Text>
      )}
      <TextInput
        ref={inputRef}
        placeholderTextColor="rgba(148, 163, 184, 0.4)"
        cursorColor="#10b981"
        selectionColor="rgba(16, 185, 129, 0.2)"
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        {...rest}
        style={rest.style}
        className={`bg-white dark:bg-slate-900/50 text-slate-900 dark:text-white border-2 rounded-2xl px-5 py-5 text-lg font-bold min-h-[64px] ${isFocused ? 'border-primary bg-primary/5' : 'border-border/60 hover:border-border'} transition-all ${inputClassName || ''}`}
      />
    </View>
  );
});
