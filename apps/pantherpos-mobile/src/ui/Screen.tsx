import React, { memo, type PropsWithChildren } from 'react';
import { ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

export const Screen = memo(({ children, style, className }: PropsWithChildren<{ style?: ViewStyle, className?: string }>) => {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView
      className={`flex-1 bg-white ${className || ''}`}
      style={[
        {
          paddingTop: insets.top,
        },
        style,
      ]}
      edges={['right', 'bottom', 'left']}
    >
      {children}
    </SafeAreaView>
  );
});
