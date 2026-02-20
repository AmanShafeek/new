import React, { useState, useEffect } from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../theme/ThemeProvider';

interface PinModalProps {
    visible: boolean;
    onClose: () => void;
    onSuccess: () => void;
    title?: string;
    requiredPin?: string; // Default to '1234' if not provided
}

export function PinModal({ visible, onClose, onSuccess, title = 'Enter PIN', requiredPin = '1234' }: PinModalProps) {
    const { colors, mode } = useThemeMode();
    const isDark = mode === 'dark';
    const [pin, setPin] = useState('');
    const [error, setError] = useState(false);

    useEffect(() => {
        if (visible) {
            setPin('');
            setError(false);
        }
    }, [visible]);

    const handlePress = (key: string) => {
        setError(false);
        if (key === 'backspace') {
            setPin(prev => prev.slice(0, -1));
        } else if (pin.length < 4) {
            const newPin = pin + key;
            setPin(newPin);
            if (newPin.length === 4) {
                if (newPin === requiredPin) {
                    setTimeout(() => {
                        onSuccess();
                        onClose();
                    }, 100);
                } else {
                    setError(true);
                    setTimeout(() => setPin(''), 300);
                }
            }
        }
    };

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'backspace'];

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View className="flex-1 justify-center items-center bg-black/60 px-6">
                <View className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl overflow-hidden relative">
                    <Pressable
                        onPress={onClose}
                        className="absolute top-4 right-4 z-10 w-8 h-8 items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-full"
                    >
                        <Ionicons name="close" size={20} color={isDark ? 'white' : 'black'} />
                    </Pressable>

                    <Text className="text-center text-lg font-black text-slate-900 dark:text-white mb-2 tracking-tight">
                        {title}
                    </Text>
                    <Text className="text-center text-xs text-slate-400 font-bold uppercase tracking-widest mb-8">
                        Manager Access Required
                    </Text>

                    {/* PIN Display */}
                    <View className="flex-row justify-center gap-4 mb-8">
                        {[0, 1, 2, 3].map(i => (
                            <View
                                key={i}
                                className={`w-4 h-4 rounded-full border-2 ${error
                                        ? 'border-rose-500 bg-rose-500'
                                        : i < pin.length
                                            ? 'border-emerald-500 bg-emerald-500'
                                            : 'border-slate-300 dark:border-slate-700'
                                    }`}
                            />
                        ))}
                    </View>

                    {error && (
                        <Text className="text-center text-rose-500 text-xs font-bold absolute top-28 left-0 right-0">Incorrect PIN</Text>
                    )}

                    {/* Keypad */}
                    <View className="flex-row flex-wrap justify-center gap-3">
                        {keys.map((k, i) => {
                            if (k === '') return <View key={i} className="w-[30%] h-16" />;

                            return (
                                <Pressable
                                    key={k}
                                    onPress={() => handlePress(k)}
                                    className={`w-[30%] h-16 items-center justify-center rounded-2xl active:scale-95 transition-transform ${k === 'backspace'
                                            ? 'bg-transparent'
                                            : 'bg-slate-50 dark:bg-slate-800 border-b-4 border-slate-200 dark:border-slate-700'
                                        }`}
                                >
                                    {k === 'backspace' ? (
                                        <Ionicons name="backspace-outline" size={24} color={isDark ? '#94a3b8' : '#64748b'} />
                                    ) : (
                                        <Text className="text-2xl font-bold text-slate-900 dark:text-white">{k}</Text>
                                    )}
                                </Pressable>
                            );
                        })}
                    </View>
                </View>
            </View>
        </Modal>
    );
}
