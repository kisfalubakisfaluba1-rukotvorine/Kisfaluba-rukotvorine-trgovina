import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Dimensions, ImageBackground, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width } = Dimensions.get('window');

export default function PaymentSuccess() {
  const router = useRouter();

  useEffect(() => {
    const clearCart = async () => {
      await AsyncStorage.removeItem('cart');
    };
    clearCart();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <ImageBackground
        source={Platform.OS === 'web' ? require('../assets/images/background-web.jpg') : require('../assets/images/background.jpg')}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
        resizeMode="cover"
      >
        <View style={styles.center}>
          <View style={[styles.box, { borderWidth: 2, borderColor: '#D4AF37', alignItems: 'center' }]}>
            <Text style={{ fontSize: 22, fontWeight: 'bold', marginBottom: 15, textAlign: 'center', color: '#111' }}>
              USPJESNO STE OBAVILI KUPNJU!
            </Text>
            <Text style={{ fontSize: 16, marginBottom: 30, textAlign: 'center', color: '#444' }}>
              Vaša narudžba je zaprimljena i plaćanje je uspjelo.
            </Text>
            
            <TouchableOpacity
              style={[styles.mainBtn, { backgroundColor: '#111', width: '100%', borderRadius: 10 }]}
              onPress={() => router.replace('/?clearCart=true')}
            >
              <Text style={{ color: '#D4AF37', fontWeight: 'bold' }}>POVRATAK U TRGOVINU</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  box: {
    width: width > 768 ? '85%' : '95%',
    maxWidth: 450,
    backgroundColor: '#fff',
    padding: 30,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 5,
  },
  mainBtn: {
    padding: 18,
    alignItems: 'center',
  }
});