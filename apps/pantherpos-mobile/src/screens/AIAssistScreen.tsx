import { useEffect, useRef, useState, useCallback } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../ui/Screen';
import { pcAiChat } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';

type Message = {
  id: string;
  sender: 'user' | 'ai' | 'system';
  text: string;
  timestamp: number;
  data?: any;
};

const SUGGESTIONS = [
  // Reports
  "Show Profit",
  "Sales Report",
  "GST Summary",
  "Low Stock Report",
  "Top Selling Items",
  "Customer Ageing",
  "Expense Report",
  "Daily Transactions",
  // Intelligence
  "Check Health",
  "Forecast",
  "Staff Performance",
  // Quick
  "How many products?",
  "Suppliers",
  "Tell a Joke",
];

export function AIAssistScreen() {
  const { colors } = useThemeMode();
  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `**Good ${timeOfDay}!** I'm your PantherPOS AI Assistant. I can help with sales reports, inventory, finances, and more. Try asking "Show Profit" or "Low Stock Report".`,
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || loading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: text.trim(),
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    scrollToEnd();

    try {
      const response = await pcAiChat(text.trim());
      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: response.reply || 'No response',
        timestamp: Date.now(),
        data: response.data,
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err: any) {
      const errorMsg: Message = {
        id: `err-${Date.now()}`,
        sender: 'system',
        text: `Connection error: ${err.message || 'Failed to reach server'}`,
        timestamp: Date.now(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      scrollToEnd();
    }
  }, [loading, scrollToEnd]);

  // Simple markdown bold rendering
  const renderBoldText = useCallback((text: string, textStyle: any) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <Text key={i} style={[textStyle, { fontWeight: '900' }]}>{part.slice(2, -2)}</Text>;
      }
      return <Text key={i} style={textStyle}>{part}</Text>;
    });
  }, []);

  const renderMessage = useCallback(({ item }: { item: Message }) => {
    const isUser = item.sender === 'user';
    const isSystem = item.sender === 'system';

    return (
      <View style={[
        s.msgRow,
        isUser ? s.msgRowRight : s.msgRowLeft,
      ]}>
        {!isUser && (
          <View style={[s.avatar, isSystem ? s.avatarSystem : s.avatarAi]}>
            <Ionicons
              name={isSystem ? 'information-circle' : 'sparkles'}
              size={18}
              color="white"
            />
          </View>
        )}
        <View style={[
          s.bubble,
          isUser ? s.bubbleUser : isSystem ? s.bubbleSystem : s.bubbleAi,
        ]}>
          <Text style={[
            s.bubbleText,
            isUser ? s.bubbleTextUser : s.bubbleTextAi,
          ]}>
            {renderBoldText(item.text, [
              s.bubbleText,
              isUser ? s.bubbleTextUser : s.bubbleTextAi,
            ])}
          </Text>
          <Text style={[s.timeText, isUser && { color: 'rgba(255,255,255,0.6)' }]}>
            {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  }, [renderBoldText]);

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={90}
      >
        {/* Header */}
        <View style={s.header}>
          <View style={s.headerIcon}>
            <Ionicons name="sparkles" size={24} color="white" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>AI ASSIST</Text>
            <Text style={s.headerSub}>PantherPOS Intelligence Engine</Text>
          </View>
          <View style={s.onlineBadge}>
            <View style={s.onlineDot} />
            <Text style={s.onlineText}>ONLINE</Text>
          </View>
        </View>

        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 8 }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToEnd}
        />

        {/* Quick Suggestions */}
        {messages.length <= 2 && (
          <View style={s.suggestionsWrap}>
            <Text style={s.suggestionsLabel}>Try asking:</Text>
            <View style={s.suggestionsRow}>
              {SUGGESTIONS.map(s_text => (
                <Pressable
                  key={s_text}
                  style={s.suggestionChip}
                  onPress={() => sendMessage(s_text)}
                >
                  <Text style={s.suggestionText}>{s_text}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Loading */}
        {loading && (
          <View style={s.loadingRow}>
            <View style={[s.avatar, s.avatarAi, { width: 28, height: 28 }]}>
              <Ionicons name="sparkles" size={14} color="white" />
            </View>
            <ActivityIndicator color="#10b981" size="small" />
            <Text style={s.loadingText}>Thinking...</Text>
          </View>
        )}

        {/* Input Bar */}
        <View style={s.inputBar}>
          <View style={s.inputWrap}>
            <TextInput
              style={s.input}
              value={input}
              onChangeText={setInput}
              placeholder="Ask PantherPOS AI..."
              placeholderTextColor="#94a3b8"
              multiline
              maxLength={500}
              onSubmitEditing={() => sendMessage(input)}
              returnKeyType="send"
              editable={!loading}
            />
            <Pressable
              style={[s.sendBtn, (!input.trim() || loading) && { opacity: 0.4 }]}
              onPress={() => sendMessage(input)}
              disabled={!input.trim() || loading}
            >
              <Ionicons name="send" size={20} color="white" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 14,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: 1,
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 2,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16,185,129,0.1)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  onlineText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#10b981',
    letterSpacing: 1,
  },
  msgRow: {
    flexDirection: 'row',
    marginBottom: 16,
    maxWidth: '85%',
    gap: 10,
  },
  msgRowLeft: {
    alignSelf: 'flex-start',
  },
  msgRowRight: {
    alignSelf: 'flex-end',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  avatarAi: {
    backgroundColor: '#10b981',
  },
  avatarSystem: {
    backgroundColor: '#6366f1',
  },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: '90%',
  },
  bubbleUser: {
    backgroundColor: '#10b981',
    borderBottomRightRadius: 6,
  },
  bubbleAi: {
    backgroundColor: '#f1f5f9',
    borderBottomLeftRadius: 6,
  },
  bubbleSystem: {
    backgroundColor: '#eef2ff',
    borderBottomLeftRadius: 6,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  bubbleTextUser: {
    color: 'white',
  },
  bubbleTextAi: {
    color: '#0f172a',
  },
  timeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
    marginTop: 6,
    textAlign: 'right',
  },
  suggestionsWrap: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  suggestionsLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#94a3b8',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    borderWidth: 1.5,
    borderColor: '#10b981',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(16,185,129,0.05)',
  },
  suggestionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#10b981',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
    fontStyle: 'italic',
  },
  inputBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#f8fafc',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#f1f5f9',
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 4,
    gap: 8,
  },
  input: {
    flex: 1,
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '600',
    maxHeight: 100,
    paddingVertical: 10,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 18,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
