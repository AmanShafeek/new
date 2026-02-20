import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../theme/ThemeProvider';

type FilterOptionProps = {
    label: string;
    sublabel?: string;
    active: boolean;
    onPress: () => void;
};

export function FilterOption({ label, sublabel, active, onPress }: FilterOptionProps) {
    const { colors } = useThemeMode();
    return (
        <Pressable
            className={`flex-row justify-between items-center p-4 px-4 rounded-xl mb-2 border ${active ? 'bg-primary/5 border-primary' : 'bg-surface border-border'}`}
            onPress={onPress}
        >
            <View>
                <Text className={`text-[15px] font-bold ${active ? 'text-primary' : 'text-text-main'}`}>{label}</Text>
                {sublabel && <Text className="text-[12px] font-medium text-text-muted mt-0.5">{sublabel}</Text>}
            </View>
            {active && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
        </Pressable>
    );
}
