import { Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './Card';

type MenuItem = {
    icon: any; // Ionicons name
    label: string;
    onPress: () => void;
    variant?: 'default' | 'danger';
};

type ActionMenuProps = {
    visible: boolean;
    onClose: () => void;
    items: MenuItem[];
};

export function ActionMenu({ visible, onClose, items }: ActionMenuProps) {
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <Pressable className="flex-1 bg-black/40 justify-start items-end pt-[60px] pr-4 backdrop-blur-sm" onPress={onClose}>
                <Card variant="elevated" className="min-w-[220px] p-0 overflow-hidden border-border/60">
                    {items.map((item, index) => (
                        <Pressable
                            key={index}
                            className={`flex-row items-center py-4 px-5 active:bg-slate-50 ${index < items.length - 1 ? 'border-b border-slate-100' : ''}`}
                            onPress={() => {
                                onClose();
                                requestAnimationFrame(() => item.onPress());
                            }}
                        >
                            <Ionicons
                                name={item.icon}
                                size={20}
                                color={item.variant === 'danger' ? '#ef4444' : '#64748b'}
                                style={{ marginRight: 12 }}
                            />
                            <Text
                                className={`text-[15px] font-bold ${item.variant === 'danger' ? 'text-rose-500' : 'text-slate-700'}`}
                            >
                                {item.label}
                            </Text>
                        </Pressable>
                    ))}
                </Card>
            </Pressable>
        </Modal>
    );
}
