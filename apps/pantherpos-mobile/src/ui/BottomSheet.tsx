import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

type BottomSheetProps = {
    visible: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    maxHeight?: string;
    className?: string;
};

export function BottomSheet({ visible, onClose, title, children, maxHeight = '70%', className }: BottomSheetProps) {
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <Pressable className="flex-1 bg-black/50 justify-end" onPress={onClose}>
                <Pressable
                    className={`bg-bg rounded-t-2xl ${className || ''}`}
                    style={{ maxHeight: maxHeight as any }}
                    onPress={(e) => e.stopPropagation()}
                >
                    <View className="flex-row justify-between items-center p-5 border-b border-border">
                        <Text className="text-lg font-bold text-slate-900">{title}</Text>
                        <Pressable onPress={onClose}>
                            <Text className="text-2xl font-semibold text-slate-500">✕</Text>
                        </Pressable>
                    </View>
                    <ScrollView className="p-5" showsVerticalScrollIndicator={false}>
                        {children}
                    </ScrollView>
                </Pressable>
            </Pressable>
        </Modal>
    );
}
