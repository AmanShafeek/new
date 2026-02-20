import * as React from 'react';
import { useRef } from 'react';

import { Animated, Text, View } from 'react-native';
import { RectButton, Swipeable } from 'react-native-gesture-handler';

type SwipeActionRender = (
    progress: Animated.AnimatedInterpolation<number>,
    dragX: Animated.AnimatedInterpolation<number>
) => React.ReactNode;

type SwipeableCardProps = {
    children: React.ReactNode;
    onDelete?: () => void;
    onEdit?: () => void;
    renderRightActions?: SwipeActionRender;
    renderLeftActions?: SwipeActionRender;
    noActionBottomMargin?: boolean;
};

export function SwipeableCard({
    children,
    onDelete,
    onEdit,
    renderRightActions,
    renderLeftActions,
    noActionBottomMargin
}: SwipeableCardProps) {
    const swipeableRef = useRef<Swipeable>(null);

    const defaultRenderRightActions: SwipeActionRender = (progress, dragX) => {
        const trans = dragX.interpolate({
            inputRange: [-100, 0],
            outputRange: [0, 100],
        });
        return (
            <View className="w-20 flex-row">
                <Animated.View className="flex-1" style={{ transform: [{ translateX: trans }] }}>
                    <RectButton
                        style={{ flex: 1, justifyContent: 'center', alignItems: 'flex-end', borderRadius: 16, marginBottom: noActionBottomMargin ? 0 : 12, backgroundColor: '#ef4444' }}
                        onPress={() => {
                            swipeableRef.current?.close();
                            onDelete?.();
                        }}
                    >
                        <Text className="text-white text-sm font-extrabold p-5">Delete</Text>
                    </RectButton>
                </Animated.View>
            </View>
        );
    };

    const defaultRenderLeftActions: SwipeActionRender = (progress, dragX) => {
        const trans = dragX.interpolate({
            inputRange: [0, 80],
            outputRange: [-80, 0],
        });
        return (
            <View className="w-20 flex-row">
                <Animated.View className="flex-1" style={{ transform: [{ translateX: trans }] }}>
                    <RectButton
                        style={{ flex: 1, justifyContent: 'center', borderRadius: 16, marginBottom: noActionBottomMargin ? 0 : 12, backgroundColor: '#10b981' }}
                        onPress={() => {
                            swipeableRef.current?.close();
                            onEdit?.();
                        }}
                    >
                        <Text className="text-white text-sm font-extrabold p-5">Edit</Text>
                    </RectButton>
                </Animated.View>
            </View>
        );
    };

    return (
        <Swipeable
            ref={swipeableRef}
            friction={2}
            leftThreshold={30}
            rightThreshold={40}
            renderRightActions={renderRightActions || (onDelete ? defaultRenderRightActions : undefined)}
            renderLeftActions={renderLeftActions || (onEdit ? defaultRenderLeftActions : undefined)}
        >
            {children}
        </Swipeable>
    );
}
