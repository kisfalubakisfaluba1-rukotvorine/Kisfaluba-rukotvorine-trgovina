import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  ImageBackground,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions
} from 'react-native';

const { width } = Dimensions.get('window');
const getColumns = () => (width > 768 ? 4 : 2);
const cardWidth = (width - (getColumns() + 1) * 20) / getColumns();

const BACKEND_URL = 'https://kisfaluba-rukotvorine-backend.onrender.com';

const SUCCESS_PATH = 'payment-success';
const CANCEL_PATH = 'payment-cancel';
const EU_CONSUMER_REDRESS_URL = 'https://consumer-redress.ec.europa.eu/index_en';
const EU_ADR_INFO_URL = 'https://commission.europa.eu/live-work-travel-eu/consumer-rights-and-complaints/resolve-your-consumer-complaint/alternative-dispute-resolution-consumers_en';

type CategoryItem = { id: string; name: string };

const WORLD_COUNTRIES = [
  { name: 'Hrvatska', isEu: true, code: '+385' },
  { name: 'Slovenija', isEu: true, code: '+386' },
  { name: 'Austrija', isEu: true, code: '+43' },
  { name: 'Njemačka', isEu: true, code: '+49' },
  { name: 'Italija', isEu: true, code: '+39' },
  { name: 'Mađarska', isEu: true, code: '+36' },
  { name: 'Belgija', isEu: true, code: '+32' },
  { name: 'Nizozemska', isEu: true, code: '+31' },
  { name: 'Francuska', isEu: true, code: '+33' },
  { name: 'Španjolska', isEu: true, code: '+34' },
  { name: 'Švedska', isEu: true, code: '+46' },
  { name: 'Poljska', isEu: true, code: '+48' },
  { name: 'BiH', isEu: false, code: '+387' },
  { name: 'Srbija', isEu: false, code: '+381' },
  { name: 'Crna Gora', isEu: false, code: '+382' },
  { name: 'SAD', isEu: false, code: '+1' },
  { name: 'Ujedinjeno Kraljevstvo', isEu: false, code: '+44' },
  { name: 'Švicarska', isEu: false, code: '+41' },
  { name: 'Kanada', isEu: false, code: '+1' },
  { name: 'Australija', isEu: false, code: '+61' },
];

const EU_COUNTRIES = [
  'Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic',
  'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary',
  'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta',
  'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia',
  'Spain', 'Sweden', 'Hrvatska', 'Slovenija', 'Njemacka', 'Austrija', 'Italija', 
  'Francuska', 'Spanjolska', 'Madarska'
];

type CustomerInfo = { 
  firstName: string; 
  lastName: string; 
  street: string; 
  streetNumber: string; 
  region: string; 
  city: string; 
  country: string; 
  postalCode: string; 
  phonePrefix: string; 
  phone: string; 
  email: string; 
  deliveryNote: string; 
};

type Variant = { key: string; size: string; color: string; stock: number; };
type Product = { 
  id: string; 
  brand: string; 
  name: string; 
  price: number; 
  costPrice: number; 
  category: string; 
  images: string[]; 
  desc?: string; 
  fit_info?: string;
  material_info?: string;
  manufacturer_info?: string;
  sustainability_info?: string;
  variants?: Variant[]; 
  qty?: number; 
  selectedVariantKey?: string; 
};
type ShippingMethodId = 'PICKUP' | 'POSTA' | 'GLS' | 'DPD' | 'WORLD';
type ShippingMethod = { id: ShippingMethodId; name: string; price: number; eta: string; };

const STORAGE_KEYS = {
  products: 'ml_products_v2',
  wishlist: 'ml_wishlist_v2',
  hero: 'ml_hero_v2',
  categories: 'ml_categories_v1',
};

const isEuCountry = (countryName: string) => {
  if (!countryName) return true;
  const normalized = countryName.trim().toLowerCase();
  return EU_COUNTRIES.some(c => normalized.includes(c.toLowerCase()) || c.toLowerCase() === normalized);
};

const SHIPPING_METHODS: ShippingMethod[] = [
  { id: 'PICKUP', name: 'Osobno preuzimanje', price: 0, eta: '0-1 dan' },
  { id: 'POSTA', name: 'Hrvatska pošta (HR/EU)', price: 4.5, eta: '2-5 dana' },
  { id: 'GLS', name: 'GLS (EU)', price: 5.5, eta: '1-3 dana' },
  { id: 'DPD', name: 'DPD (EU)', price: 6.0, eta: '1-3 dana' },
  { id: 'WORLD', name: 'Međunarodna dostava (Izvan EU)', price: 15.0, eta: '5-12 dana' },
];

const normalizeCoupon = (s: string) => s.trim().toUpperCase();
const isEmailValid = (s: string) => !s?.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const isPostalValid = (s: string) => s.trim().length >= 4;
const isPhoneValid = (s: string) => /^\+?\d[\d\s-]{6,}$/.test((s || '').trim());

const ukloniKvacice = (tekst: string) => {
  if (!tekst) return '';
  return tekst.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
};

const ensureVariants = (p: Product): Variant[] => {
  if (p.variants && p.variants.length) return p.variants;
  return [{ key: 'ONE|DEFAULT', size: 'ONE', color: 'DEFAULT', stock: 9999 }];
};

const sumQtyInCartForVariant = (cart: Product[], productId: string, variantKey?: string) =>
  cart.filter((i) => i.id === productId && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT'))
      .reduce((s, i) => s + (i.qty || 1), 0);

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'c1', name: 'MAJICE' }, { id: 'c2', name: 'HLAČE' }, { id: 'c3', name: 'KRATKE HLAČE' },
  { id: 'c4', name: 'TRENIRKE' }, { id: 'c5', name: 'PATIKE' }, { id: 'c6', name: 'JAKNE' },
  { id: 'c7', name: 'CIPELE' }, { id: 'c8', name: 'OSTALO' },
];

const normCat = (s: string) => s.trim().toUpperCase();
const firstImg = (p?: { images?: string[] }) => (p?.images?.[0] ? p.images[0] : 'https://via.placeholder.com/300x400.png?text=Nema+slike');

export default function Index() {
  const router = useRouter();
  const url = Linking.useURL(); 
  const [showSplash, setShowSplash] = useState(true);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const [isBootLoading, setIsBootLoading] = useState(true);

  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3 | 4>(1);

  const { width } = useWindowDimensions();
  const isDesktop = width > 1024;

  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [category, setCategory] = useState<string>('SVE');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantKey, setSelectedVariantKey] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [isSizePickerOpen, setIsSizePickerOpen] = useState(false);

  const [cart, setCart] = useState<Product[]>([]);
  const [isCartVisible, setIsCartVisible] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [isCheckoutVisible, setIsCheckoutVisible] = useState(false);
  const [codEnabled, setCodEnabled] = useState(true);
  const [coupons, setCoupons] = useState<any[]>([]);

  const [acceptTerms, setAcceptTerms] = useState(false);
  const [ackWithdrawal, setAckWithdrawal] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [isWishlistVisible, setIsWishlistVisible] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [activeDepartment, setActiveDepartment] = useState('SVE');
  const [otvorenIzbornik, setOtvorenIzbornik] = useState('');
  const [sortMode, setSortMode] = useState<'NEWEST' | 'CHEAPEST' | 'EXPENSIVE'>('NEWEST');
  const [isSortOpen, setIsSortOpen] = useState(false);

  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const [heroTitle, setHeroTitle] = useState('DESIGNER OUTLET');
  const [heroSub, setHeroSub] = useState('IZRAVNO OD PROIZVOĐAČA');
  const [heroImg, setHeroImg] = useState('https://images.unsplash.com/photo-1445205170230-053b83016050?q=80');
const [currentHeroIdx, setCurrentHeroIdx] = useState(0);

  // Pretvori tekst iz baze (koji sada ima više slika odvojenih zarezom) u pravu listu slika
  const heroSlides = useMemo(() => {
    if (!heroImg) return [];
    // Razdvajamo slike po zarezu ili novom redu i brišemo praznine
    const arr = heroImg.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    // Ako nema slika, stavi defaultnu, inače vrati listu
    return arr.length > 0 ? arr : ['https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1000'];
  }, [heroImg]);

  // Tajmer koji vrti slike svakih 8 sekundi (8000 ms)
  useEffect(() => {
    // Ako ima samo jedna slika, nema potrebe za tajmerom
    if (heroSlides.length <= 1) return; 
    
    const timer = setInterval(() => {
      setCurrentHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 8000);
    
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const [customerInfo, setCustomerInfo] = useState<CustomerInfo>({ 
    firstName: '', 
    lastName: '', 
    street: '', 
    streetNumber: '', 
    region: '', 
    city: '', 
    country: 'Hrvatska', 
    postalCode: '', 
    phonePrefix: '+385', 
    phone: '', 
    email: '', 
    deliveryNote: '' 
  });
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [isPhonePrefixPickerOpen, setIsPhonePrefixPickerOpen] = useState(false);

  const [shippingMethodId, setShippingMethodId] = useState<ShippingMethodId>('POSTA');
  const [promoCode, setPromoCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code?: string; amount: number }>({ code: undefined, amount: 0 });

  const [isLegalVisible, setIsLegalVisible] = useState(false);
  const [legalTab, setLegalTab] = useState<'TRGOVAC' | 'UVJETI' | 'PRIVATNOST' | 'POVRAT' | 'PRIGOVOR' | 'SPOROVI' | 'PLACANJE' | 'DOSTAVA' | 'OBRAZAC_RASKID'>('TRGOVAC');

  const [isComplaintVisible, setIsComplaintVisible] = useState(false);
  const [complaintFullName, setComplaintFullName] = useState('');
  const [complaintEmail, setComplaintEmail] = useState('');
  const [complaintPhone, setComplaintPhone] = useState('');
  const [complaintOrderId, setComplaintOrderId] = useState('');
  const [complaintMsg, setComplaintMsg] = useState('');

  const LEGAL = useMemo(() => ({
    TRGOVAC: `PODACI O TRGOVCU\n\nNaziv: KIŠFALUBA j.d.o.o.\nSjedište: Zagorska ulica 40, 31300 Branjina, Hrvatska\nOIB: 82125639708\nMBS: 030294101\nDatum osnivanja: 02.08.2024.\nDirektor i vlasnik: Miroslav Predojević\nKontakt telefon: +385 91 785 5577\nKontakt email: kisfaluba.rukotvorine@gmail.com\n\nNapomena: Ovi podaci služe za identifikaciju trgovca i kontakt s korisnicima.`,
    UVJETI: `OPĆI UVJETI PRODAJE (SAŽETAK)\n\n1) Predmet: Aplikacija omogućuje pregled proizvoda i naručivanje.\n2) Cijene: Sve cijene su u EUR. Prije potvrde kupnje prikazuje se ukupna cijena.\n3) Opisi i fotografije: moguća su manja odstupanja.\n4) Dostupnost: kupnja ovisi o zalihi.\n5) Materijalni nedostaci: Trgovac odgovara za materijalne nedostatke stvari sukladno Zakonu o obveznim odnosima.\n6) Kontakt: kisfaluba.rukotvorine@gmail.com / +385 91 785 5577`,
    PLACANJE: `NAČINI PLAĆANJA I SIGURNOST\n\n- Kartično plaćanje: Stripe (kartice).\n- Sigurnost: broj kartice se NE sprema u aplikaciji.\n- Kupnja je valjana nakon potvrde uplate.`,
    DOSTAVA: `DOSTAVA, ROKOVI I TROŠAK\n\nDostava se odabire u checkoutu.\nPrimjeri metoda i cijena:\n- Osobno preuzimanje: 0 EUR\n- Hrvatska pošta: 4.50 EUR\n- GLS: 5.50 EUR\n- DPD: 6.00 EUR\n\nRokovi ovise o dostavnoj službi i dostupnosti robe.`,
    PRIVATNOST: `POLITIKA PRIVATNOSTI (GDPR - SAŽETAK)\n\nVoditelj obrade: KIŠFALUBA j.d.o.o.\nKontakt: kisfaluba.rukotvorine@gmail.com\n\nPrava: pristup, ispravak, brisanje, prigovor. Zahtjeve šaljete emailom.`,
    POVRAT: `POVRAT I JEDNOSTRANI RASKID (14 DANA)\n\n1. PRAVO NA POVRAT\nKupac ima pravo vratiti robu u roku od 14 dana od preuzimanja.\n2. TROŠAK POVRATA - VAŽNO!\nPrema članku 77. Zakona o zaštiti potrošača, IZRAVNE TROŠKOVE POVRATA ROBE SNOSI KUPAC.\n3. KAKO VRATITI ROBU?\nJavite nam se na email: kisfaluba.rukotvorine@gmail.com\n4. NE PRIMAMO pakete s otkupninom.\n5. POVRAT NOVCA vršimo na vaš IBAN.`,
    OBRAZAC_RASKID: `STANDARDNI OBRAZAC ZA JEDNOSTRANI RASKID UGOVORA\n\nPrimatelj: KIŠFALUBA j.d.o.o., Zagorska ulica 40, 31300 Branjina\nE-mail: kisfaluba.rukotvorine@gmail.com\n\nJa, ________ izjavljujem da jednostrano raskidam Ugovor o kupnji robe: ________\nNaručeno dana: ________\nZaprimljeno dana: ________\nIme i adresa potrošača: ________\nPotpis: ________`,
    PRIGOVOR: `REKLAMACIJE / PISANI PRIGOVOR\n\nE-mail: kisfaluba.rukotvorine@gmail.com\nAdresa: KIŠFALUBA j.d.o.o., Zagorska ulica 40, 31300 Branjina\n\nMolimo navedite ime, opis problema i broj narudžbe. Odgovaramo u roku 15 dana.`,
    SPOROVI: `RJEŠAVANJE SPOROVA / ADR\n\nPrvo pokušavamo riješiti stvar dogovorom. Potrošač može koristiti tijela za alternativno rješavanje sporova ili EU portal "Consumer Redress in the EU".`
  }), []);

  useEffect(() => {
    setTimeout(() => {
      Animated.timing(fadeAnim, { toValue: 0, duration: 500, useNativeDriver: true }).start(() => {
        setShowSplash(false);
      });
    }, 1500);
  }, []);

  useEffect(() => {
    const fetchSettingsAndCategories = async () => {
      try {
        const resSettings = await fetch(`${BACKEND_URL}/settings`, { headers: { 'ngrok-skip-browser-warning': 'true' } });
        const dataSettings = await resSettings.json();
        if (dataSettings) {
          if (dataSettings.cod_enabled !== undefined) setCodEnabled(dataSettings.cod_enabled);
          if (dataSettings.hero_img) setHeroImg(dataSettings.hero_img);
          if (dataSettings.hero_title) setHeroTitle(dataSettings.hero_title);
          if (dataSettings.hero_sub) setHeroSub(dataSettings.hero_sub);
          if (dataSettings.coupons) setCoupons(dataSettings.coupons);
        }
        const resCats = await fetch(`${BACKEND_URL}/api/categories`, { headers: { 'ngrok-skip-browser-warning': 'true' } });
        const dataCats = await resCats.json();
        if (dataCats && dataCats.length > 0) setCategories(dataCats);
      } catch (err) { console.log('Greška učitavanja:', err); }
    };
    fetchSettingsAndCategories();
    const interval = setInterval(fetchSettingsAndCategories, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/products`, { headers: {'ngrok-skip-browser-warning': 'true'} });
        const data = await res.json();
        const formattedData = data.map((item: any) => ({
          ...item, id: String(item.id), desc: item.description, costPrice: item.cost_price, price: Number(item.price)
        }));
        setProducts(formattedData);
      } catch (err) { console.log('Greška pri dohvaćanju proizvoda:', err); }
    };
    loadProducts();
    const interval = setInterval(loadProducts, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [w] = await Promise.all([ AsyncStorage.getItem(STORAGE_KEYS.wishlist) ]);
        if (w) setWishlistIds(JSON.parse(w));
      } catch (e) { console.log('BOOT LOAD ERROR', e); } finally { setIsBootLoading(false); }
    })();
  }, []);

  useEffect(() => {
    if (isBootLoading) return;
    AsyncStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds)).catch(() => {});
  }, [wishlistIds, isBootLoading]);

  const openLegal = (tab: typeof legalTab) => { setLegalTab(tab); setIsLegalVisible(true); };
  const openUrlInBrowser = async (url: string) => { try { await WebBrowser.openBrowserAsync(url); } catch (e) { Linking.openURL(url).catch(() => {}); } };

const filteredProducts = useMemo(() => {
    let list = [...products];

    // 1. GLAVNA LOGIKA (Pametno prepoznavanje odjela)
    if (activeDepartment !== 'SVE') {
      list = list.filter((p) => {
        const combined = ((p.name || '') + ' ' + (p.category || '') + ' ' + (p.desc || '')).toLowerCase();
        if (activeDepartment === 'ŽENE') return combined.includes('žen') || combined.includes('zen');
        if (activeDepartment === 'MUŠKARCI') return combined.includes('muš') || combined.includes('mus');
        if (activeDepartment === 'DJECA') return combined.includes('djec') || combined.includes('dječ');
        return true;
      });
    }

    // 2. KATEGORIJE (Majice, Hlače...)
    if (category !== 'SVE') {
      list = list.filter((p) => normCat(p.category || '') === normCat(category));
    }

    // 3. PAMETNA PRETRAGA BEZ KVAČICA (Više riječi, bilo koji redoslijed)
    const q = ukloniKvacice(searchText.trim().toLowerCase());
    if (q) {
      const searchWords = q.split(' ').filter(Boolean);
      list = list.filter((p) => {
        const combinedText = ukloniKvacice(
          `${p.brand || ''} ${p.name || ''} ${p.desc || ''} ${p.category || ''}`.toLowerCase()
        );
        // Provjerava sadrži li spojeni tekst SVE upisane riječi
        return searchWords.every(word => combinedText.includes(word));
      });
    }

    // 4. SORTIRANJE
    if (sortMode === 'CHEAPEST') list.sort((a, b) => a.price - b.price);
    if (sortMode === 'EXPENSIVE') list.sort((a, b) => b.price - a.price);
    if (sortMode === 'NEWEST') list.sort((a, b) => Number(b.id) - Number(a.id));

    return list;
  }, [products, category, searchText, sortMode, activeDepartment]);

  const wishlistProducts = useMemo(() => products.filter((p) => wishlistIds.includes(p.id)), [products, wishlistIds]);
  const toggleWishlist = (id: string) => { setWishlistIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]); };
  const isInWishlist = (id: string) => wishlistIds.includes(id);

  // --- MATEMATIKA KOŠARICE ---
  const cartCalculation = useMemo(() => {
    // 1. Zbrojimo iznos samo za proizvode (Vrijednost robe)
    let rawSubtotal = cart.reduce((s, i) => s + Number(i.price) * Number(i.qty || 1), 0);
    const isExport = !isEuCountry(customerInfo.country);
    let finalSubtotal = rawSubtotal;
    if (isExport) finalSubtotal = rawSubtotal / 1.25;
    
    // 2. Odredimo cijenu dostave
    const shipping = SHIPPING_METHODS.find((x) => x.id === shippingMethodId) || SHIPPING_METHODS[0];
    
    // 3. Računamo popust ako postoji kupon
    let discountVal = 0;
    if (appliedCoupon?.code) {
      const c = coupons.find((x: any) => (x.code || '').toUpperCase() === appliedCoupon.code);
      if (c) {
        if (c.type === 'PERCENT') discountVal = (finalSubtotal * c.value) / 100;
        if (c.type === 'FIX') discountVal = c.value;
      }
    }
    
    // ZABRANA: Popust ne smije biti veći od robe. Dostava se ne može pokriti popustom.
    const finalDiscount = Math.min(discountVal, finalSubtotal);

// 4. Ukupno za platiti = Roba - Popust + Dostava
    const stvarnaDostava = finalSubtotal >= 500 ? 0 : (shipping?.price || 0);
    let total = finalSubtotal - finalDiscount + stvarnaDostava;
    total = Math.max(0, total);
    const taxAmount = isExport ? 0 : (total - (total / 1.25));

    return {
      rawSubtotal,
      finalSubtotal,
      shippingPrice: stvarnaDostava,
      total,
      taxAmount,
      isExport,
      finalDiscount
    };
  }, [cart, shippingMethodId, appliedCoupon, customerInfo.country, coupons]);

const validateStep1 = () => {
    const c = customerInfo;
    const isRegionRequired = ['SAD', 'Kanada', 'Australija'].includes(c.country);

    const fullPhone = c.phonePrefix + c.phone;

    if (!c.firstName.trim() || !c.lastName.trim() || !c.street.trim() || !c.streetNumber.trim() || !c.city.trim() || !c.country.trim() || !c.postalCode.trim() || !isPostalValid(c.postalCode) || !c.phone.trim() || !isPhoneValid(fullPhone)) {
      Alert.alert('Podaci', 'Provjerite jeste li ispravno popunili sva obavezna polja (Ime, Prezime, Adresa, Telefon).');
      return false;
    }
    if (isRegionRequired && !c.region.trim()) {
      Alert.alert('Podaci', `Za državu ${c.country} je obavezno unijeti saveznu državu / regiju.`);
      return false;
    }
    // NOVA PROVJERA: E-mail je sada obavezan i mora biti valjan
    if (!c.email.trim() || !isEmailValid(c.email)) {
      Alert.alert('Podaci', 'Molimo unesite ispravnu e-mail adresu. Ona je obavezna za dostavu računa i potvrde narudžbe.');
      return false;
    }
    return true;
  }

  const validateCheckout = () => {
    return validateStep1();
  };

  const validateConsents = () => {
    if (!acceptTerms) return false;
    if (!ackWithdrawal) return false;
    return true;
  };

  const applyCoupon = () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon({ code: undefined, amount: 0 });
      return Alert.alert('Kupon', 'Unesite promo kod.');
    }
    
    const c = coupons.find((x: any) => (x.code || '').toUpperCase() === code);
    
    if (!c) {
      setAppliedCoupon({ code: undefined, amount: 0 });
      return Alert.alert('Kupon', 'Neispravan promo kod.');
    }
    
    setAppliedCoupon({ code, amount: 0 }); // Amount se sad računa u cartCalculation
    setPromoCode(''); 
    Alert.alert('Kupon', `Kupon uspješno primijenjen!`);
  };

  const clearCoupon = () => { 
    setPromoCode(''); 
    setAppliedCoupon({ code: undefined, amount: 0 }); 
  };

  const addToCart = (p: Product, variantKey?: string) => {
    const vKey = (variantKey || p.selectedVariantKey || 'ONE|DEFAULT').toUpperCase();
    const vars = ensureVariants(p);
    const v = vars.find((x) => x.key === vKey) || vars[0];
    const already = sumQtyInCartForVariant(cart, p.id, v.key);
    if ((v?.stock ?? 9999) <= already) return Alert.alert('Zaliha', 'Nema dovoljno zalihe za odabranu varijantu.');
    setCart((prev) => {
      const existing = prev.find((x) => x.id === p.id && (x.selectedVariantKey || 'ONE|DEFAULT') === v.key);
      if (existing) {
        return prev.map((x) => x.id === p.id && (x.selectedVariantKey || 'ONE|DEFAULT') === v.key ? { ...x, qty: (x.qty || 1) + 1 } : x);
      }
      return [...prev, { ...p, qty: 1, selectedVariantKey: v.key }];
    });
  };

  const incQty = (id: string, variantKey?: string) => {
    setCart((prev) => {
      const item = prev.find((i) => i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT'));
      if (!item) return prev;
      const prod = products.find((p) => p.id === id);
      if (!prod) return prev;
      const vars = ensureVariants(prod);
      const v = vars.find((x) => x.key === (variantKey || 'ONE|DEFAULT')) || vars[0];
      const already = sumQtyInCartForVariant(prev, id, v.key);
      if ((v?.stock ?? 9999) <= already) {
        Alert.alert('Zaliha', 'Dosegnuta je maksimalna dostupna količina za ovu varijantu.');
        return prev;
      }
      return prev.map((i) => i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT') ? { ...i, qty: (i.qty || 1) + 1 } : i);
    });
  };

  const decQty = (id: string, variantKey?: string) => {
    setCart((prev) => {
      const item = prev.find((i) => i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT'));
      if (!item) return prev;
      const nextQty = (item.qty || 1) - 1;
      if (nextQty <= 0) return prev.filter((i) => !(i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT')));
      return prev.map((i) => i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT') ? { ...i, qty: nextQty } : i);
    });
  };

  const removeFromCart = (id: string, variantKey?: string) => {
    setCart((prev) => prev.filter((i) => !(i.id === id && (i.selectedVariantKey || 'ONE|DEFAULT') === (variantKey || 'ONE|DEFAULT'))));
  };

  const finalizeOrder = async () => {
    if (!validateCheckout()) return Alert.alert('Podaci', 'Provjerite jeste li ispravno popunili sva polja.');
    if (!validateConsents()) return Alert.alert('Uvjeti', 'Morate prihvatiti uvjete korištenja.');
    try {
      const orderData = {
        name: customerInfo.firstName + ' ' + customerInfo.lastName,
        address: `${customerInfo.street} ${customerInfo.streetNumber}, ${customerInfo.postalCode} ${customerInfo.city}${customerInfo.region ? ', ' + customerInfo.region : ''}, ${customerInfo.country}` + (customerInfo.deliveryNote ? ` (Napomena: ${customerInfo.deliveryNote})` : ''),
        phone: customerInfo.phonePrefix + ' ' + customerInfo.phone,
        email: customerInfo.email,
        total: cartCalculation.total,
        items: cart,
        discount: appliedCoupon?.code ? { code: appliedCoupon.code, amount: cartCalculation.finalDiscount } : null
      };
      
      const response = await fetch(`${BACKEND_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify(orderData),
      });
      if (response.ok) {
        if (Platform.OS === 'web') alert('Hvala! Narudžba je uspješno zaprimljena!');
        else Alert.alert('Hvala!', 'Narudžba je uspješno zaprimljena!');
        setCart([]);
        setCustomerInfo({ firstName: '', lastName: '', street: '', streetNumber: '', region: '', city: '', postalCode: '', country: 'Hrvatska', phonePrefix: '+385', phone: '', email: '', deliveryNote: '' });
        setIsCheckoutVisible(false);
        setCheckoutStep(1);
      } else {
        Alert.alert('Greška', 'Server nije uspio spremiti narudžbu.');
      }
    } catch (error) {
      console.log("Greška:", error);
      Alert.alert('Veza prekinuta', 'Provjeri je li server upaljen!');
    }
  };

  const handleStripePayment = async () => {
    if (!validateCheckout()) return Alert.alert('Podaci', 'Provjerite jeste li ispravno popunili sva polja.');
    if (!validateConsents()) return Alert.alert('Uvjeti', 'Morate prihvatiti uvjete korištenja.');
    
    try {
      setIsPaying(true);

      const returnUrl = Linking.createURL('payment-success');

      const formattedCustomerInfo = {
        ...customerInfo,
        address: `${customerInfo.street} ${customerInfo.streetNumber}, ${customerInfo.postalCode} ${customerInfo.city}${customerInfo.region ? ', ' + customerInfo.region : ''}, ${customerInfo.country}` + (customerInfo.deliveryNote ? ` (Napomena: ${customerInfo.deliveryNote})` : ''),
        phone: customerInfo.phonePrefix + ' ' + customerInfo.phone,
      };

      const response = await fetch(`${BACKEND_URL}/create-checkout-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify({ 
          items: cart, 
          customer: formattedCustomerInfo, 
          total: cartCalculation.total, 
          shippingPrice: cartCalculation.shippingPrice,
          discount: appliedCoupon?.code ? { code: appliedCoupon.code, amount: cartCalculation.finalDiscount } : null,
          isApp: Platform.OS !== 'web',
          returnUrl: returnUrl 
        }),
      });
      
      const data = await response.json();
      if (!data.url) throw new Error('Stripe URL nije vraćen.');
      
      if (Platform.OS === 'web') {
        setIsCheckoutVisible(false);
        window.location.href = data.url;
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, returnUrl);
      
      if (result.type === 'success' || ((result as any).url && (result as any).url.includes('payment-success'))) {
        setCart([]);
        setCustomerInfo({ firstName: '', lastName: '', street: '', streetNumber: '', region: '', city: '', postalCode: '', country: 'Hrvatska', phonePrefix: '+385', phone: '', email: '', deliveryNote: '' });
        setIsCheckoutVisible(false);
        setCheckoutStep(1);
      } else {
        setIsCheckoutVisible(true);
        Alert.alert('Plaćanje prekinuto', 'Niste dovršili plaćanje pa narudžba nije poslana. Vaša košarica je i dalje tu.');
      }
    } catch (err) {
      console.log(err);
      Alert.alert('Greška', 'Neuspjelo pokretanje Stripe plaćanja.');
    } finally {
      setIsPaying(false);
    }
  };

 const submitComplaint = async () => {
    const name = complaintFullName.trim();
    const msg = complaintMsg.trim();
    
    if (!name || !msg) return Alert.alert('Prigovor', 'Obavezno: Ime i opis prigovora.');
    if (complaintEmail.trim() && !isEmailValid(complaintEmail)) return Alert.alert('Prigovor', 'Email nije valjan.');
    if (complaintPhone.trim() && !isPhoneValid(complaintPhone)) return Alert.alert('Prigovor', 'Telefon nije valjan.');
    
    const newId = Date.now().toString();
    const item = {
      id: newId,
      fullName: name,
      email: complaintEmail.trim() || undefined,
      phone: complaintPhone.trim() || undefined,
      orderId: complaintOrderId.trim() || undefined,
      message: msg,
      status: 'NEW',
    };

    try {
      const res = await fetch(`${BACKEND_URL}/api/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify(item),
      });

      if (res.ok) {
        Alert.alert('Prigovor zaprimljen', 'Zaprimili smo prigovor. Odgovor ide u pisanom obliku u roku 15 dana.');
      } else {
        Alert.alert('Greška', 'Greška pri slanju na server.');
      }
    } catch (err) {
      console.log('Greška pri slanju prigovora na server:', err);
      Alert.alert('Greška', 'Nije moguće poslati prigovor. Provjerite vezu.');
    }

    setComplaintFullName(''); 
    setComplaintEmail(''); 
    setComplaintPhone(''); 
    setComplaintOrderId(''); 
    setComplaintMsg(''); 
    setIsComplaintVisible(false);
  };

  if (isBootLoading) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator />
        <Text style={{ marginTop: 10, color: '#666' }}>Učitavanje...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <Image 
          source={Platform.OS === 'web' ? require('../../assets/images/background-web.jpg') : require('../../assets/images/background.jpg')} 
          style={{ width: '100%', height: '100%' }} 
          resizeMode="cover" 
        />
      </View>
      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>KISFALUBA RUKOTVORINE</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <TouchableOpacity onPress={() => setIsWishlistVisible(true)}>
            <Heart color="black" size={24} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openLegal('TRGOVAC')}>
            <Info color="black" size={24} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setIsCartVisible(true)}>
            <View>
              <ShoppingBag color="black" size={24} />
              {cart.length > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{cart.reduce((s, i) => s + (i.qty || 1), 0)}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
<ImageBackground source={{ uri: heroSlides[currentHeroIdx] || heroImg }} style={styles.heroBox}>
        <View style={styles.heroOverlay}>
          <Text style={styles.heroSubText}>{heroSub}</Text>
          <Text style={styles.heroMainText}>{heroTitle}</Text>
          
          {/* Točkice (indikatori) pokazuju se samo ako ima više od 1 slike */}
          {heroSlides.length > 1 && (
            <View style={{ flexDirection: 'row', gap: 8, position: 'absolute', bottom: 15 }}>
              {heroSlides.map((_, idx) => (
                <View 
                  key={idx} 
                  style={{ 
                    width: 8, 
                    height: 8, 
                    borderRadius: 4, 
                    backgroundColor: currentHeroIdx === idx ? '#fff' : 'rgba(255,255,255,0.4)' 
                  }} 
                />
              ))}
            </View>
          )}
        </View>
      </ImageBackground>
{/* NOVO: GLAVNA NAVIGACIJA (Žene | Muškarci | Djeca) */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, paddingVertical: 15, borderBottomWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff', flexWrap: 'wrap' }}>
        
        {/* GUMB ZA POČETNU (MASTER RESET) */}
        <TouchableOpacity 
          onPress={() => {
            setActiveDepartment('SVE');
            setCategory('SVE');
            setSearchText('');
          }}
          style={{ marginRight: 10, backgroundColor: '#f0f0f0', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#ddd' }}
        >
          <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#111' }}>🏠 POČETNA</Text>
        </TouchableOpacity>

        {['SVE', 'ŽENE', 'MUŠKARCI', 'DJECA'].map((dep) => (
          <TouchableOpacity key={dep} onPress={() => setActiveDepartment(dep)}>
            <Text style={{ 
              fontSize: 16, 
              fontWeight: activeDepartment === dep ? '900' : '600', 
              color: activeDepartment === dep ? '#111' : '#718096', 
              borderBottomWidth: activeDepartment === dep ? 3 : 0, 
              paddingBottom: 6, 
              borderColor: '#111',
              letterSpacing: 1
            }}>
              {dep}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
        <View style={{ paddingHorizontal: 12, paddingTop: 14 }}>
          <View style={styles.searchWrap}>
            <Search size={18} color="black" />
            <TextInput 
             style={[styles.searchInput, { fontWeight: 'bold' }]}
              placeholder="Pretraži (brend, naziv, opis...)" 
              value={searchText} 
              onChangeText={setSearchText} 
            />
            {searchText.length > 0 && (
              <TouchableOpacity onPress={() => setSearchText('')} style={{ padding: 5 }}>
                <X size={18} color="#999" />
              </TouchableOpacity>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.filterLabel}>KATEGORIJA</Text>
              <TouchableOpacity style={styles.dropdownBtn} onPress={() => setIsCategoryOpen(true)} activeOpacity={0.85}>
                <Text style={[styles.dropdownText, { fontWeight: 'bold' }]}>{category}</Text>
                <Text style={styles.dropdownArrow}> ▾ </Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.filterLabel}>SORTIRAJ</Text>
              <TouchableOpacity style={styles.dropdownBtn} onPress={() => setIsSortOpen(true)} activeOpacity={0.85}>
                <Text style={[styles.dropdownText, { fontWeight: 'bold' }]}>{sortMode === 'NEWEST' ? 'Najnovije' : sortMode === 'CHEAPEST' ? 'Najjeftinije' : 'Najskuplje'}</Text>
                <Text style={styles.dropdownArrow}> ▾ </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.grid}>
          {filteredProducts.map((p) => (
            <Pressable 
              key={p.id} 
onPress={() => { 
                setSelectedProduct(p); 
                setSelectedImageIdx(0); 
                const vars = ensureVariants(p); 
                setSelectedVariantKey(vars[0]?.key || 'ONE|DEFAULT');
                setSelectedColor(vars[0]?.color || 'DEFAULT');
              }}
              style={({ hovered }) => [ 
                styles.card, 
                { 
                  transform: [{ scale: hovered ? 1.05 : 1 }], 
                  backgroundColor: hovered ? '#fcfcfc' : '#fff', 
                  zIndex: hovered ? 10 : 1, 
                  elevation: hovered ? 10 : 2, 
                  shadowOpacity: hovered ? 0.3 : 0.05 
                } 
              ]}
            >
              <View style={styles.imgWrap}>
                <Image source={{ uri: firstImg(p) }} style={styles.img} resizeMode="contain" />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.bText}>{p.brand}</Text>
                <TouchableOpacity onPress={() => toggleWishlist(p.id)} style={{ padding: 6 }}>
                  <Heart size={18} color="black" fill={isInWishlist(p.id) ? 'black' : 'transparent'} />
                </TouchableOpacity>
              </View>
              <Text style={styles.nText}>{p.name}</Text>
              <Text style={styles.catText}>{p.category}</Text>
              <Text style={styles.pText}>{Number(p.price).toFixed(2).replace('.', ',')} EUR</Text>
              <Text style={{ fontSize: 11, color: '#666', marginTop: 4 }}>Varijante: {ensureVariants(p).length} | Ukupno kom: {ensureVariants(p).reduce((s, v) => s + (v.stock || 0), 0)}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.ctaBox}>
          <Text style={styles.ctaText}>Ako vam se sviđa, ostavite mi lajk i komentirajte.</Text>
        </View>

        <View style={styles.legalFooter}>
          <Text style={styles.legalTitle}>INFORMACIJE</Text>
          <View style={styles.legalRow}>
            <TouchableOpacity onPress={() => openLegal('TRGOVAC')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Podaci o trgovcu</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => openLegal('UVJETI')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Uvjeti prodaje</Text></TouchableOpacity>
          </View>
          <View style={styles.legalRow}>
            <TouchableOpacity onPress={() => openLegal('PRIVATNOST')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Privatnost (GDPR)</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => openLegal('POVRAT')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Povrat / 14 dana</Text></TouchableOpacity>
          </View>
          <View style={styles.legalRow}>
            <TouchableOpacity onPress={() => openLegal('OBRAZAC_RASKID')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Obrazac raskida</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => openLegal('DOSTAVA')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Dostava</Text></TouchableOpacity>
          </View>
          <View style={styles.legalRow}>
            <TouchableOpacity onPress={() => setIsComplaintVisible(true)} style={styles.legalBtn}><Text style={styles.legalBtnText}>Prigovor (forma)</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => openLegal('SPOROVI')} style={styles.legalBtn}><Text style={styles.legalBtnText}>Sporovi (ADR)</Text></TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* --- MODALI --- */}

      <Modal visible={isSortOpen} transparent animationType="fade">
        <TouchableOpacity style={styles.dropdownOverlay} activeOpacity={1} onPress={() => setIsSortOpen(false)}>
          <View style={styles.dropdownBox}>
            <Text style={styles.dropdownTitle}>Sortiraj</Text>
            {([{ id: 'NEWEST', label: 'Najnovije' }, { id: 'CHEAPEST', label: 'Najjeftinije' }, { id: 'EXPENSIVE', label: 'Najskuplje' }] as const).map((x) => (
              <TouchableOpacity key={x.id} style={[ styles.dropdownItem, sortMode === x.id && styles.dropdownItemActive ]} onPress={() => { setSortMode(x.id); setIsSortOpen(false); }}>
                <Text style={[ styles.dropdownItemText, sortMode === x.id && styles.dropdownItemTextActive ]}>{x.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={isCategoryOpen} transparent animationType="fade">
        <TouchableOpacity style={styles.dropdownOverlay} activeOpacity={1} onPress={() => setIsCategoryOpen(false)}>
          <View style={styles.dropdownBox}>
            <Text style={styles.dropdownTitle}>Odaberi kategoriju</Text>
            <TouchableOpacity key="SVE" style={[ styles.dropdownItem, category === 'SVE' && styles.dropdownItemActive ]} onPress={() => { setCategory('SVE'); setIsCategoryOpen(false); }}>
              <Text style={[ styles.dropdownItemText, category === 'SVE' && styles.dropdownItemTextActive ]}>SVE</Text>
            </TouchableOpacity>
            {categories.map((c) => (
              <TouchableOpacity key={c.id} style={[ styles.dropdownItem, c.name === category && styles.dropdownItemActive ]} onPress={() => { setCategory(c.name); setIsCategoryOpen(false); }}>
                <Text style={[ styles.dropdownItemText, c.name === category && styles.dropdownItemTextActive ]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* NOVI DIZAJN: PROIZVOD (ABOUT YOU STIL - 2 STUPCA) */}
      <Modal visible={selectedProduct !== null} animationType="slide">
        {selectedProduct && (
<SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: 20, zIndex: 10 }}>
              <TouchableOpacity onPress={() => setSelectedProduct(null)}>
                <ChevronLeft color="black" size={30} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => {
                  setCategory(selectedProduct.category);
                  setSelectedProduct(null);
                }}
                style={{ marginLeft: 10 }}
              >
                <Text style={{ fontSize: 12, color: '#666', textTransform: 'uppercase' }}>
                  Početna / <Text style={{ color: '#000', fontWeight: 'bold' }}>{selectedProduct.category}</Text> / {selectedProduct.brand}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView>
              <View style={{ flexDirection: isDesktop ? 'row' : 'column', maxWidth: 1200, alignSelf: 'center', width: '100%', marginTop: 10 }}>
                
                {/* LIJEVI STUPAC (SLIKE) */}
                <View style={{ flex: isDesktop ? 1.2 : 1, paddingHorizontal: 20 }}>
                  <Image source={{ uri: selectedProduct.images?.[selectedImageIdx] || firstImg(selectedProduct) }} style={{ width: '100%', height: isDesktop ? 600 : 350, borderRadius: 10, backgroundColor: '#f4f4f4' }} resizeMode="contain" />
                  {selectedProduct.images?.length > 1 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 15 }}>
                      {selectedProduct.images.map((u, idx) => (
                        <TouchableOpacity key={`${u}-${idx}`} onPress={() => setSelectedImageIdx(idx)} style={[ styles.thumbWrap, idx === selectedImageIdx ? styles.thumbWrapActive : null ]}>
                          <Image source={{ uri: u }} style={styles.thumb} resizeMode="cover" />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                {/* DESNI STUPAC (INFORMACIJE I GUMBI) */}
                <View style={{ flex: 1, paddingHorizontal: isDesktop ? 40 : 25, paddingBottom: 40 }}>
<View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start', 
                }}
              >
                <View style={{ flex: 1, paddingRight: 15 }}> 
                  <Text style={[styles.bText, { lineHeight: 14 }]}>{selectedProduct.brand}</Text>
                  <Text style={{ fontSize: 24, fontWeight: '900', marginTop: 4, lineHeight: 28 }}>
                    {selectedProduct.name}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#666', marginTop: 6 }}>
                    {selectedProduct.category}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => toggleWishlist(selectedProduct.id)}
                  style={{ padding: 8, marginTop: -4 }}
                >
                  <Heart
                    size={24}
                    color="black"
                    fill={
                      isInWishlist(selectedProduct.id) ? 'black' : 'transparent'
                    }
                  />
                </TouchableOpacity>
              </View>
                <View style={{ marginVertical: 10 }}>
                 <Text style={{ fontSize: 22, fontWeight: 'bold' }}>{selectedProduct.price} EUR</Text>
                <Text style={{ fontSize: 11, color: '#888', marginTop: 2 }}>(Oslobođeno PDV-a prema čl. 90. st. 2. Zakona o PDV-u)</Text>
               </View>

                  {/* ABOUT YOU IZBORNICI --- */}
                  <View style={{ marginTop: 15, marginBottom: 20, borderTopWidth: 1, borderColor: '#eee' }}>
                    {/* 1. DIZAJN I DODACI */}
                    {selectedProduct.desc && selectedProduct.desc.trim() !== '' && (
                      <View style={{ borderBottomWidth: 1, borderColor: '#eee' }}>
                        <TouchableOpacity 
                          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 }}
                          onPress={() => setOtvorenIzbornik(otvorenIzbornik === 'opis' ? '' : 'opis')}
                        >
                          <Text style={{ fontWeight: 'bold', fontSize: 15 }}>Dizajn i dodaci</Text>
                          <Text style={{ fontSize: 18, color: '#666' }}>{otvorenIzbornik === 'opis' ? '^' : 'v'}</Text>
                        </TouchableOpacity>
                        
                        {otvorenIzbornik === 'opis' && (
                          <View style={{ paddingBottom: 15 }}>
                            <Text style={{ color: '#444', lineHeight: 22 }}>
                              {selectedProduct.desc}
                            </Text>
                            <Text style={{ color: '#888', fontSize: 12, marginTop: 10 }}>Br. proizvoda: {selectedProduct.id}</Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* 2. VELIČINA I KROJ */}
                    {(selectedProduct as any).fit_info && (selectedProduct as any).fit_info.trim() !== '' && (
                      <View style={{ borderBottomWidth: 1, borderColor: '#eee' }}>
                        <TouchableOpacity 
                          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 }}
                          onPress={() => setOtvorenIzbornik(otvorenIzbornik === 'kroj' ? '' : 'kroj')}
                        >
                          <Text style={{ fontWeight: 'bold', fontSize: 15 }}>Veličina i kroj</Text>
                          <Text style={{ fontSize: 18, color: '#666' }}>{otvorenIzbornik === 'kroj' ? '^' : 'v'}</Text>
                        </TouchableOpacity>
                        
                        {otvorenIzbornik === 'kroj' && (
                          <View style={{ paddingBottom: 15 }}>
                            <Text style={{ color: '#444', lineHeight: 22 }}>
                              {(selectedProduct as any).fit_info}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* 3. MATERIJAL I NJEGA */}
                    {(selectedProduct as any).material_info && (selectedProduct as any).material_info.trim() !== '' && (
                      <View style={{ borderBottomWidth: 1, borderColor: '#eee' }}>
                        <TouchableOpacity 
                          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 }}
                          onPress={() => setOtvorenIzbornik(otvorenIzbornik === 'materijal' ? '' : 'materijal')}
                        >
                          <Text style={{ fontWeight: 'bold', fontSize: 15 }}>Materijal i njega</Text>
                          <Text style={{ fontSize: 18, color: '#666' }}>{otvorenIzbornik === 'materijal' ? '^' : 'v'}</Text>
                        </TouchableOpacity>
                        
                        {otvorenIzbornik === 'materijal' && (
                          <View style={{ paddingBottom: 15 }}>
                            <Text style={{ color: '#444', lineHeight: 22 }}>
                              {(selectedProduct as any).material_info}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* 4. INFORMACIJE O PROIZVOĐAČU */}
                    {(selectedProduct as any).manufacturer_info && (selectedProduct as any).manufacturer_info.trim() !== '' && (
                      <View style={{ borderBottomWidth: 1, borderColor: '#eee' }}>
                        <TouchableOpacity 
                          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 }}
                          onPress={() => setOtvorenIzbornik(otvorenIzbornik === 'proizvodac' ? '' : 'proizvodac')}
                        >
                          <Text style={{ fontWeight: 'bold', fontSize: 15 }}>Informacije o proizvođaču</Text>
                          <Text style={{ fontSize: 18, color: '#666' }}>{otvorenIzbornik === 'proizvodac' ? '^' : 'v'}</Text>
                        </TouchableOpacity>
                        
                        {otvorenIzbornik === 'proizvodac' && (
                          <View style={{ paddingBottom: 15 }}>
                            <Text style={{ color: '#444', lineHeight: 22 }}>
                              {(selectedProduct as any).manufacturer_info}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* 5. ODRŽIVOST I MATERIJALI */}
                    {(selectedProduct as any).sustainability_info && (selectedProduct as any).sustainability_info.trim() !== '' && (
                      <View style={{ borderBottomWidth: 1, borderColor: '#eee' }}>
                        <TouchableOpacity 
                          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 }}
                          onPress={() => setOtvorenIzbornik(otvorenIzbornik === 'odrzivost' ? '' : 'odrzivost')}
                        >
                          <Text style={{ fontWeight: 'bold', fontSize: 15 }}>Održivost i materijali</Text>
                          <Text style={{ fontSize: 18, color: '#666' }}>{otvorenIzbornik === 'odrzivost' ? '^' : 'v'}</Text>
                        </TouchableOpacity>
                        
                        {otvorenIzbornik === 'odrzivost' && (
                          <View style={{ paddingBottom: 15 }}>
                            <Text style={{ color: '#444', lineHeight: 22 }}>
                              {(selectedProduct as any).sustainability_info}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}
                  </View>

                {/* ODABIR BOJE */}
                  {Array.from(new Set(ensureVariants(selectedProduct).map(v => v.color))).length > 0 && Array.from(new Set(ensureVariants(selectedProduct).map(v => v.color)))[0] !== 'DEFAULT' && Array.from(new Set(ensureVariants(selectedProduct).map(v => v.color)))[0] !== 'Standard' && (
                    <View style={{ marginBottom: 15 }}>
                      <Text style={{ fontWeight: 'bold', marginBottom: 8 }}>Boja: <Text style={{ fontWeight: 'normal', color: '#666' }}>{selectedColor}</Text></Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        {Array.from(new Set(ensureVariants(selectedProduct).map(v => v.color))).map(c => (
                          <TouchableOpacity
                            key={c}
                            onPress={() => {
                              setSelectedColor(c);
                              const firstForColor = ensureVariants(selectedProduct).find(v => v.color === c && v.stock > 0) || ensureVariants(selectedProduct).find(v => v.color === c);
                              if (firstForColor) setSelectedVariantKey(firstForColor.key);
                            }}
                            style={{
                              paddingVertical: 8, paddingHorizontal: 15, borderRadius: 20, borderWidth: 1,
                              borderColor: selectedColor === c ? '#000' : '#ddd',
                              backgroundColor: selectedColor === c ? '#000' : '#fff',
                            }}
                          >
                            <Text style={{ color: selectedColor === c ? '#fff' : '#000', fontWeight: 'bold', fontSize: 12 }}>{c}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* VELIČINA I DODAVANJE U KOŠARICU */}
                  <View style={{ marginBottom: 14 }}>
                    <Text style={{ fontWeight: 'bold', marginBottom: 8 }}>Veličina</Text>
                    <TouchableOpacity style={[ styles.dropdownBtn, { borderColor: '#2b6cb0', borderWidth: 2, height: 55 } ]} onPress={() => setIsSizePickerOpen(true)}>
                      <Text style={{ fontSize: 16, fontWeight: '600', color: '#111' }}>
                        {selectedProduct && selectedVariantKey ? ensureVariants(selectedProduct).find((v) => v.key === selectedVariantKey)?.size || 'Klikni za odabir' : 'Klikni za odabir'}
                      </Text>
                      <Text style={{ fontSize: 18, color: '#2b6cb0', fontWeight: 'bold' }}>IZABERI ▾</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity style={styles.mainBtn} onPress={() => { 
                    if (!selectedVariantKey) return Alert.alert('Pažnja', 'Molimo prvo odaberite veličinu!'); 
                    addToCart(selectedProduct, selectedVariantKey); 
                    setSelectedProduct(null); 
                    setSelectedVariantKey(''); 
                  }}>
                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>DODAJ U KOSARICU</Text>
                  </TouchableOpacity>

                  {/* INFORMACIJE O DOSTAVI I POVRATU (FIKSNO) */}
                  <View style={{ marginTop: 20, borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 4, paddingHorizontal: 15 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#e0e0e0' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={{ fontSize: 18, marginRight: 10 }}>🚚</Text>
                        <Text style={{ fontWeight: 'bold', fontSize: 14, color: '#111' }}>
                          {selectedProduct.price >= 300 ? 'Besplatna dostava' : 'Besplatna dostava iznad 500 EUR'}
                        </Text>
                      </View>
                      {selectedProduct.price >= 300 && (
                        <View style={{ backgroundColor: '#008a5e', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 }}>
                          <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>Besplatno</Text>
                        </View>
                      )}
                    </View>

                    <View style={{ paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#e0e0e0' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <Text style={{ fontSize: 18, marginRight: 10 }}>⏱️</Text>
                        <Text style={{ fontWeight: 'bold', fontSize: 14, color: '#111' }}>4 do 5 radnih dana</Text>
                      </View>
                      <View style={{ backgroundColor: '#f5f5f5', padding: 12, borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={{ fontSize: 12, color: '#333', flex: 1 }}>Odaberi veličinu za točniju procjenu vremena dostave.</Text>
                        <Text style={{ fontSize: 16, color: '#666', marginLeft: 10 }}>ℹ️</Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 15 }}>
                      <Text style={{ fontSize: 18, marginRight: 10 }}>🔁</Text>
                      <Text style={{ fontWeight: 'bold', fontSize: 14, color: '#111' }}>14 Dana pravo na povrat</Text>
                    </View>
                  </View>

                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      <Modal visible={isWishlistVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <Text style={{ fontWeight: 'bold' }}>WISHLIST</Text>
            <TouchableOpacity onPress={() => setIsWishlistVisible(false)}>
              <X color="black" size={30} />
            </TouchableOpacity>
          </View>
          <ScrollView>
            {wishlistProducts.length === 0 ? (
              <View style={{ padding: 20 }}><Text style={{ color: '#666' }}>Nema spremljenih proizvoda.</Text></View>
          ) : (
              wishlistProducts.map((p) => (
                <TouchableOpacity key={p.id} style={styles.wishItem} onPress={() => { 
                  setSelectedProduct(p); 
                  setSelectedImageIdx(0); 
                  const vars = ensureVariants(p); 
                  setSelectedVariantKey(vars[0]?.key || 'ONE|DEFAULT');
                  setSelectedColor(vars[0]?.color || 'DEFAULT');
                  setIsWishlistVisible(false); 
                }}>
                  <Image source={{ uri: firstImg(p) }} style={{ width: 52, height: 52, borderRadius: 10 }} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontWeight: 'bold' }}>{p.brand} {p.name}</Text>
                    <Text style={styles.pText}>{Number(p.price).toFixed(2).replace('.', ',')} EUR</Text>
                  </View>
                  <TouchableOpacity onPress={() => toggleWishlist(p.id)} style={{ padding: 10 }}>
                    <Heart size={20} color="black" fill="black" />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={isLegalVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.modalHeader}>
            <Text style={{ fontWeight: 'bold' }}>INFORMACIJE</Text>
            <TouchableOpacity onPress={() => setIsLegalVisible(false)}>
              <X color="black" size={30} />
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingHorizontal: 12, marginBottom: 8 }}>
            {(['TRGOVAC', 'UVJETI', 'PLACANJE', 'DOSTAVA', 'PRIVATNOST', 'POVRAT', 'OBRAZAC_RASKID', 'PRIGOVOR', 'SPOROVI'] as const).map((t) => (
              <TouchableOpacity key={t} onPress={() => setLegalTab(t)} style={[ styles.legalTab, legalTab === t && styles.legalTabActive ]}>
                <Text style={[ styles.legalTabText, legalTab === t && styles.legalTabTextActive ]}>
                  {t === 'TRGOVAC' ? 'Trgovac' : t === 'UVJETI' ? 'Uvjeti' : t === 'PLACANJE' ? 'Plaćanje' : t === 'DOSTAVA' ? 'Dostava' : t === 'PRIVATNOST' ? 'Privatnost' : t === 'POVRAT' ? 'Povrat' : t === 'OBRAZAC_RASKID' ? 'Obrazac' : t === 'PRIGOVOR' ? 'Prigovor' : 'Sporovi'}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <ScrollView style={{ paddingHorizontal: 16 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.legalText}>{(LEGAL as any)[legalTab]}</Text>
         {legalTab === 'PRIVATNOST' && (
              <TouchableOpacity style={[styles.mainBtn, { backgroundColor: '#000', marginBottom: 15 }]} onPress={() => openUrlInBrowser('https://www.kisfaluba.hr/politika-privatnosti')}>
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>PROČITAJ PUNU POLITIKU PRIVATNOSTI</Text>
              </TouchableOpacity>
            )}
            {legalTab === 'UVJETI' && (
              <TouchableOpacity style={[styles.mainBtn, { backgroundColor: '#000', marginBottom: 15 }]} onPress={() => openUrlInBrowser('https://www.kisfaluba.hr/uvjeti-prodaje')}>
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>PROČITAJ PUNE UVJETE PRODAJE</Text>
              </TouchableOpacity>
            )}
            {legalTab === 'PRIGOVOR' || legalTab === 'POVRAT' || legalTab === 'PRIVATNOST' || legalTab === 'OBRAZAC_RASKID' ? (
              <View style={{ marginTop: 14, marginBottom: 30 }}>
                <TouchableOpacity style={[styles.mainBtn, { backgroundColor: '#111' }]} onPress={() => {
                  const mail = 'kisfaluba.rukotvorine@gmail.com';
                  let subject = ''; let body = '';
                  if (legalTab === 'PRIGOVOR') { subject = 'Prigovor / reklamacija'; body = 'Poštovani,\n\nPodnosim pisani prigovor.\n\nIme i prezime: \nKontakt: \nBroj narudžbe: \n\nOpis prigovora:\n\nLijep pozdrav,\n'; }
                  else if (legalTab === 'OBRAZAC_RASKID' || legalTab === 'POVRAT') { subject = 'Jednostrani raskid ugovora (14 dana)'; body = 'Poštovani,\n\nOvim putem izjavljujem da jednostrano raskidam ugovor.\n\nIme i prezime: \nAdresa: \nTelefon/email: \nBroj narudžbe: \n\nLijep pozdrav,\n'; }
                  else { subject = 'GDPR upit'; body = 'Poštovani,\n\nMolim postupanje po GDPR zahtjevu.\n\nLijep pozdrav,\n'; }
                  Linking.openURL(`mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
                }}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>POŠALJI EMAIL (PREDLOŽAK)</Text>
                </TouchableOpacity>
              </View>
            ) : legalTab === 'SPOROVI' ? (
              <View style={{ marginTop: 14, marginBottom: 30 }}>
                <TouchableOpacity style={[styles.mainBtn, { backgroundColor: '#111' }]} onPress={() => openUrlInBrowser(EU_CONSUMER_REDRESS_URL)}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>OTVORI "CONSUMER REDRESS" (EU)</Text>
                </TouchableOpacity>
                <View style={{ height: 10 }} />
                <TouchableOpacity style={[styles.mainBtn, { backgroundColor: '#444' }]} onPress={() => openUrlInBrowser(EU_ADR_INFO_URL)}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>OTVORI ADR INFO (EU)</Text>
                </TouchableOpacity>
              </View>
            ) : <View style={{ height: 18 }} />}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={isComplaintVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1, padding: 20 }}>
          <View style={styles.modalHeader}>
            <Text style={{ fontSize: 18, fontWeight: 'bold' }}>PRIGOVOR / REKLAMACIJA</Text>
            <TouchableOpacity onPress={() => setIsComplaintVisible(false)}>
              <X color="black" size={30} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <TextInput style={styles.input} placeholder="Ime i prezime *" value={complaintFullName} onChangeText={setComplaintFullName} />
            <TextInput style={[ styles.input, complaintEmail && !isEmailValid(complaintEmail) ? { borderColor: 'red', borderBottomWidth: 2 } : null ]} placeholder="Email (opcionalno)" value={complaintEmail} onChangeText={setComplaintEmail} keyboardType="email-address" autoCapitalize="none" />
            <TextInput style={styles.input} placeholder="Telefon (opcionalno)" value={complaintPhone} onChangeText={setComplaintPhone} keyboardType="phone-pad" />
            <TextInput style={styles.input} placeholder="Broj narudžbe (opcionalno)" value={complaintOrderId} onChangeText={setComplaintOrderId} />
            <Text style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>Opišite problem što detaljnije.</Text>
            <TextInput style={[styles.input, { minHeight: 90 }]} placeholder="Opis prigovora *" value={complaintMsg} onChangeText={setComplaintMsg} multiline />
            <TouchableOpacity style={styles.mainBtn} onPress={submitComplaint}>
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>POŠALJI PRIGOVOR</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openLegal('PRIGOVOR')} style={{ marginTop: 16 }}>
              <Text style={{ textAlign: 'center', textDecorationLine: 'underline' }}>Pročitaj pravila prigovora</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={isCartVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <Text style={{ fontWeight: 'bold' }}>KOŠARICA</Text>
            <TouchableOpacity onPress={() => setIsCartVisible(false)}>
              <X color="black" size={30} />
            </TouchableOpacity>
          </View>
          <ScrollView>
            {cart.length === 0 ? (
              <View style={{ padding: 20 }}><Text style={{ color: '#666' }}>Košarica je prazna.</Text></View>
            ) : (
            cart.map((item) => (
              <View key={`${item.id}_${item.selectedVariantKey || 'ONE'}`} style={{ flexDirection: 'row', paddingVertical: 15, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: '#eee' }}>
                
                {/* 1. KLIKABILNA SLIKA ZA LIGHTBOX */}
                <TouchableOpacity onPress={() => setLightboxImg(firstImg(item))} activeOpacity={0.8}>
                  <Image source={{ uri: firstImg(item) }} style={{ width: 80, height: 110, borderRadius: 8, backgroundColor: '#f5f5f5' }} resizeMode="cover" />
                </TouchableOpacity>

                {/* 2. PODACI O ARTIKLU (Kompaktno) */}
                <View style={{ flex: 1, marginLeft: 15, justifyContent: 'space-between' }}>
                  
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontWeight: 'bold', fontSize: 14, color: '#111' }}>{item.brand}</Text>
                      <Text style={{ fontSize: 13, color: '#444', marginTop: 2 }} numberOfLines={1}>{item.name}</Text>
                      <Text style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                        Veličina: <Text style={{color: '#111', fontWeight: 'bold'}}>{item.selectedVariantKey?.split('|')[0] || 'Univerzalna'}</Text>
                      </Text>
                    </View>
                    
                    {/* Diskretni gumb za brisanje (X) u kutu */}
                    <TouchableOpacity onPress={() => removeFromCart(item.id, item.selectedVariantKey)} style={{ padding: 4 }}>
                      <X size={20} color="#999" />
                    </TouchableOpacity>
                  </View>

                  {/* 3. CIJENA I KONTROLA KOLIČINE U ISTOM REDU */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10 }}>
                   <Text style={{ fontWeight: 'bold', fontSize: 16 }}>{item.price.toFixed(2).replace('.', ',')} EUR</Text>
                    
                    {/* Kompaktni gumbići za količinu */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9f9f9', borderRadius: 20, borderWidth: 1, borderColor: '#eee' }}>
                      <TouchableOpacity style={{ padding: 6, paddingHorizontal: 12 }} onPress={() => decQty(item.id, item.selectedVariantKey)}>
                        <Minus size={14} color="#000" />
                      </TouchableOpacity>
                      <Text style={{ fontWeight: 'bold', fontSize: 13, minWidth: 20, textAlign: 'center' }}>{item.qty || 1}</Text>
                      <TouchableOpacity style={{ padding: 6, paddingHorizontal: 12 }} onPress={() => incQty(item.id, item.selectedVariantKey)}>
                        <Plus size={14} color="#000" />
                      </TouchableOpacity>
                    </View>
                  </View>

                </View>
              </View>
            ))
            )}
          </ScrollView>
          <View style={styles.cartFooter}>
           <Text style={{ textAlign: 'center', marginBottom: 10, fontWeight: 'bold' }}>Subtotal: {cartCalculation.finalSubtotal.toFixed(2).replace('.', ',')} EUR</Text>
            <TouchableOpacity 
              style={[ styles.mainBtn, { opacity: cart.length === 0 ? 0.5 : 1 } ]} 
              disabled={cart.length === 0} 
              onPress={() => { 
                setIsCartVisible(false); 
                setIsCheckoutVisible(true); 
                setCheckoutStep(1); 
                setPaymentConfirmed(false); 
                setAcceptTerms(false); 
                setAckWithdrawal(false); 
                setAcceptPrivacy(false); 
              }}
            >
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>NASTAVI NA PLAĆANJE</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* 👉 WIZARD ZA CHECKOUT */}
      <Modal visible={isCheckoutVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1, padding: 20 }}>
          <View style={styles.checkoutHeader}>
            <Text style={styles.checkoutTitle}>DOSTAVA I PLAĆANJE</Text>
            <TouchableOpacity onPress={() => setIsCheckoutVisible(false)} style={{ padding: 6 }}>
              <X color="black" size={26} />
            </TouchableOpacity>
          </View>

          {/* POKAZIVAČ NAPRETKA */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, paddingHorizontal: 5 }}>
            <Text style={{ fontWeight: checkoutStep >= 1 ? 'bold' : 'normal', color: checkoutStep >= 1 ? '#000' : '#ccc', fontSize: 10 }}>1. Adresa</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: checkoutStep >= 2 ? '#000' : '#eee', marginHorizontal: 4 }} />
            <Text style={{ fontWeight: checkoutStep >= 2 ? 'bold' : 'normal', color: checkoutStep >= 2 ? '#000' : '#ccc', fontSize: 10 }}>2. Dostava</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: checkoutStep >= 3 ? '#000' : '#eee', marginHorizontal: 4 }} />
            <Text style={{ fontWeight: checkoutStep >= 3 ? 'bold' : 'normal', color: checkoutStep >= 3 ? '#000' : '#ccc', fontSize: 10 }}>3. Pregled</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: checkoutStep === 4 ? '#000' : '#eee', marginHorizontal: 4 }} />
            <Text style={{ fontWeight: checkoutStep === 4 ? 'bold' : 'normal', color: checkoutStep === 4 ? '#000' : '#ccc', fontSize: 10 }}>4. Plaćanje</Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            
            {/* --- KORAK 1: ADRESA --- */}
            {checkoutStep === 1 && (
              <View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={[styles.outlinedContainer, { flex: 1 }]}>
                    <Text style={styles.outlinedLabel}>Ime</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.firstName} onChangeText={(v) => setCustomerInfo({ ...customerInfo, firstName: v })} textContentType="givenName" />
                  </View>
                  <View style={[styles.outlinedContainer, { flex: 1 }]}>
                    <Text style={styles.outlinedLabel}>Prezime</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.lastName} onChangeText={(v) => setCustomerInfo({ ...customerInfo, lastName: v })} textContentType="familyName" />
                  </View>
                </View>
                
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={[styles.outlinedContainer, { flex: 2 }]}>
                    <Text style={styles.outlinedLabel}>Ulica</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.street} onChangeText={(v) => setCustomerInfo({ ...customerInfo, street: v })} textContentType="streetAddressLine1" />
                  </View>
                  <View style={[styles.outlinedContainer, { flex: 1 }]}>
                    <Text style={styles.outlinedLabel}>Kućni broj</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.streetNumber} onChangeText={(v) => setCustomerInfo({ ...customerInfo, streetNumber: v })} />
                  </View>
                </View>

                {/* PAMETNA REGIJA */}
                {['SAD', 'Kanada', 'Australija'].includes(customerInfo.country) && (
                  <View style={[styles.outlinedContainer, !customerInfo.region.trim() ? { borderColor: 'red' } : null]}>
                    <Text style={styles.outlinedLabel}>Savezna država / Regija (Obavezno za {customerInfo.country})</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.region} onChangeText={(v) => setCustomerInfo({ ...customerInfo, region: v })} textContentType="addressState" placeholder="Npr. CA, NY, Texas..." placeholderTextColor="#ccc" />
                  </View>
                )}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={[styles.outlinedContainer, { flex: 1 }, customerInfo.postalCode && !isPostalValid(customerInfo.postalCode) ? { borderColor: 'red' } : null]}>
                    <Text style={styles.outlinedLabel}>Poštanski broj</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.postalCode} onChangeText={(v) => setCustomerInfo({ ...customerInfo, postalCode: v })} keyboardType="numeric" textContentType="postalCode" />
                  </View>
                  <View style={[styles.outlinedContainer, { flex: 1 }]}>
                    <Text style={styles.outlinedLabel}>Mjesto</Text>
                    <TextInput style={styles.outlinedInput} value={customerInfo.city} onChangeText={(v) => setCustomerInfo({ ...customerInfo, city: v })} textContentType="addressCity" />
                  </View>
                </View>

                {/* PAMETNI TELEFON */}
                <View style={[styles.outlinedContainer, customerInfo.phone && !isPhoneValid(customerInfo.phonePrefix + customerInfo.phone) ? { borderColor: 'red' } : null]}>
                  <Text style={styles.outlinedLabel}>Telefon</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity onPress={() => setIsPhonePrefixPickerOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', borderRightWidth: 1, borderColor: '#eee', paddingRight: 8, paddingVertical: 4, marginRight: 8 }}>
                      <Text style={{ fontSize: 16, color: '#000' }}>{customerInfo.phonePrefix}</Text>
                      <Text style={{ fontSize: 12, color: '#666', marginLeft: 4 }}>▼</Text>
                    </TouchableOpacity>
                    <TextInput style={[styles.outlinedInput, { flex: 1, paddingVertical: 4 }]} value={customerInfo.phone} onChangeText={(v) => setCustomerInfo({ ...customerInfo, phone: v })} keyboardType="phone-pad" textContentType="telephoneNumber" placeholder="91 234 5678" placeholderTextColor="#ccc" />
                  </View>
                </View>

                <View style={styles.outlinedContainer}>
                  <Text style={styles.outlinedLabel}>Dodatne informacije o dostavi (Neobavezno)</Text>
                  <TextInput style={styles.outlinedInput} value={customerInfo.deliveryNote} onChangeText={(v) => setCustomerInfo({ ...customerInfo, deliveryNote: v })} placeholder="Npr. Kuća s dva stana, ostaviti kod susjeda..." placeholderTextColor="#ccc" />
                </View>

                <View style={[styles.outlinedContainer, customerInfo.email && !isEmailValid(customerInfo.email) ? { borderColor: 'red' } : null]}>
                <Text style={styles.outlinedLabel}>E-mail adresa *</Text>
                  <TextInput style={styles.outlinedInput} value={customerInfo.email} onChangeText={(v) => setCustomerInfo({ ...customerInfo, email: v })} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
                </View>

                <TouchableOpacity style={styles.outlinedContainer} onPress={() => setIsCountryPickerOpen(true)}>
                  <Text style={styles.outlinedLabel}>Zemlja</Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                     <Text style={{ fontSize: 16, color: '#000', fontWeight: '500' }}>{customerInfo.country}</Text>
                     <ChevronRight color="#000" size={20} />
                  </View>
                </TouchableOpacity>
                
                <TouchableOpacity onPress={() => {
                  if(validateStep1()) setCheckoutStep(2);
                }} style={[ styles.mainBtn, { backgroundColor: '#000', marginTop: 10 } ]}>
                  <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>Spremi i nastavi ➔</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* --- KORAK 2: DOSTAVA I KUPON --- */}
            {checkoutStep === 2 && (
              <View>
                <View style={styles.fakeCard}>
                  <Text style={{ fontWeight: 'bold', marginBottom: 6 }}>Odabir dostave</Text>
                  {SHIPPING_METHODS.map((m) => (
                    <TouchableOpacity key={m.id} onPress={() => setShippingMethodId(m.id)} style={[ styles.shipRow, shippingMethodId === m.id && styles.shipRowActive ]}>
                <Text style={{ fontWeight: shippingMethodId === m.id ? 'bold' : 'normal' }}>{m.name} • {cartCalculation.finalSubtotal >= 300 ? '0.00 EUR (Besplatno)' : m.price.toFixed(2) + ' EUR'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.fakeCard}>
                  <Text style={{ fontWeight: 'bold', marginBottom: 6 }}>Kupon / Promo kod</Text>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <TextInput 
                      style={[styles.input, { flex: 1, marginBottom: 0, height: 48 }]} 
                      placeholder="npr. LUXE10" 
                      value={promoCode} 
                      onChangeText={setPromoCode} 
                      autoCapitalize="characters" 
                    />
  <TouchableOpacity
  style={{
    backgroundColor: '#000',
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 5,
    paddingHorizontal: 12
  }}
  onPress={() => applyCoupon()}
  activeOpacity={0.7}
>
  <Text 
    style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}
    numberOfLines={1}
    adjustsFontSizeToFit
  >
    PRIMIJENI
  </Text>
</TouchableOpacity>
                  </View>
                  {cartCalculation.finalDiscount > 0 && (
                    <TouchableOpacity onPress={clearCoupon} style={{ marginTop: 10 }} activeOpacity={0.7}>
                      <Text style={{ textAlign: 'center', textDecorationLine: 'underline', color: '#e53e3e', fontWeight: 'bold' }}>
                        Ukloni kupon -{cartCalculation.finalDiscount.toFixed(2)} EUR
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <TouchableOpacity onPress={() => setCheckoutStep(1)} style={[ styles.mainBtn, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#000', flex: 1 } ]}>
                    <Text style={{ color: '#000', fontWeight: 'bold', fontSize: 14 }}>Otkazati</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setCheckoutStep(3)} style={[ styles.mainBtn, { backgroundColor: '#000', flex: 2 } ]}>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>Pregled narudžbe ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* --- KORAK 3: PREGLED NARUDŽBE --- */}
            {checkoutStep === 3 && (
              <View>
                <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 15 }}>Pregled narudžbe</Text>
                
                <View style={{ marginBottom: 20 }}>
                  {cart.map((item) => (
                    <View key={`${item.id}_${item.selectedVariantKey || 'ONE'}`} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: '#eee' }}>
                      <Image source={{ uri: firstImg(item) }} style={{ width: 50, height: 50, borderRadius: 8, marginRight: 12, backgroundColor: '#f9f9f9' }} resizeMode="cover" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: '#111' }}>{item.brand} {item.name}</Text>
                        <Text style={{ fontSize: 12, color: '#666', marginTop: 4 }}>Količina: {item.qty}  •  Veličina: {item.selectedVariantKey?.split('|')[0] || 'Standard'}</Text>
                      </View>
                     <Text style={{ textAlign: 'right', fontWeight: 'bold', fontSize: 15 }}>{(item.price * (item.qty || 1)).toFixed(2).replace('.', ',')} EUR</Text>
                    </View>
                  ))}
                </View>
{/* NOVO: PODACI O NARUČITELJU */}
                <View style={[styles.fakeCard, { marginBottom: 20 }]}>
                  <Text style={{ fontWeight: 'bold', marginBottom: 10, fontSize: 16 }}>Podaci o dostavi</Text>
                  <Text style={{ fontSize: 14, color: '#333', marginBottom: 4 }}>
                    <Text style={{ fontWeight: '600' }}>{customerInfo.firstName} {customerInfo.lastName}</Text>
                  </Text>
                  <Text style={{ fontSize: 14, color: '#333', marginBottom: 4 }}>
                    {customerInfo.street} {customerInfo.streetNumber}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#333', marginBottom: 4 }}>
                    {customerInfo.postalCode} {customerInfo.city}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#333', marginBottom: 4 }}>
                    {customerInfo.country} {customerInfo.region ? `(${customerInfo.region})` : ''}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#333', marginTop: 6 }}>
                    <Text style={{ fontWeight: '600' }}>Telefon:</Text> {customerInfo.phonePrefix} {customerInfo.phone}
                  </Text>
                  {!!customerInfo.email && (
                    <Text style={{ fontSize: 14, color: '#333', marginTop: 2 }}>
                      <Text style={{ fontWeight: '600' }}>E-mail:</Text> {customerInfo.email}
                    </Text>
                  )}
                  {!!customerInfo.deliveryNote && (
                    <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderColor: '#ddd' }}>
                      <Text style={{ fontSize: 13, color: '#666', fontStyle: 'italic' }}>
                        Napomena: {customerInfo.deliveryNote}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.fakeCard}>
                  <Text style={{ fontWeight: 'bold', marginBottom: 6 }}>Sažetak troškova</Text>
           <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text>Vrijednost robe:</Text>
                    <Text>{cartCalculation.finalSubtotal.toFixed(2).replace('.', ',')} EUR</Text>
                  </View>
                  
                  {cartCalculation.finalDiscount > 0 && (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                      <Text style={{ color: '#e53e3e' }}>Popust ({appliedCoupon.code}):</Text>
                      <Text style={{ color: '#e53e3e' }}>-{cartCalculation.finalDiscount.toFixed(2).replace('.', ',')} EUR</Text>
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                    <Text>Dostava:</Text>
                    <Text>{cartCalculation.shippingPrice.toFixed(2).replace('.', ',')} EUR</Text>
                  </View>
                  
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, borderTopWidth: 1, borderColor: '#ddd', paddingTop: 10 }}>
                    <Text style={{ fontWeight: 'bold', fontSize: 16 }}>UKUPNO ZA PLATITI:</Text>
                    <Text style={{ fontWeight: 'bold', fontSize: 16 }}>{cartCalculation.total.toFixed(2).replace('.', ',')} EUR</Text>
                  </View>
                </View>

             {/* UVJETI PRODAJE OBAVEZNO OVDJE */}
                <View style={{ marginTop: 14 }}>
                  <TouchableOpacity style={[ styles.checkRow, !acceptTerms ? { opacity: 0.95 } : null ]} onPress={() => setAcceptTerms((v) => !v)} activeOpacity={0.8}>
                    <View style={[ styles.checkBox, acceptTerms && styles.checkBoxActive ]} />
                    <Text style={styles.checkText}>Prihvaćam uvjete prodaje (obavezno)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[ styles.checkRow, !ackWithdrawal ? { opacity: 0.95 } : null ]} onPress={() => setAckWithdrawal((v) => !v)} activeOpacity={0.8}>
                    <View style={[ styles.checkBox, ackWithdrawal && styles.checkBoxActive ]} />
                    <Text style={styles.checkText}>Upoznat sam s pravom na jednostrani raskid (obavezno)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[ styles.checkRow, !acceptPrivacy ? { opacity: 0.95 } : null ]} onPress={() => setAcceptPrivacy((v) => !v)} activeOpacity={0.8}>
                    <View style={[ styles.checkBox, acceptPrivacy && styles.checkBoxActive ]} />
                    <Text style={styles.checkText}>Prihvaćam politiku privatnosti i obradu podataka (neobavezno)</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                  <TouchableOpacity onPress={() => setCheckoutStep(2)} style={[ styles.mainBtn, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#000', flex: 1 } ]}>
                    <Text style={{ color: '#000', fontWeight: 'bold', fontSize: 14 }}>Nazad</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    if (validateConsents()) {
                      setCheckoutStep(4);
                    } else {
                      Alert.alert('Uvjeti', 'Morate prihvatiti uvjete prodaje za nastavak.');
                    }
                  }} style={[ styles.mainBtn, { backgroundColor: '#000', flex: 2 } ]}>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>Dalje na plaćanje ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* --- KORAK 4: PLAĆANJE --- */}
            {checkoutStep === 4 && (
              <View>
                <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 15 }}>Odaberite način plaćanja</Text>
                
                {codEnabled && (
                  <View style={{ marginTop: 10 }}>
                    <TouchableOpacity onPress={finalizeOrder} disabled={isPaying} style={[ styles.mainBtn, { backgroundColor: '#28a745' } ]}>
                      <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>NARUČI POUZEĆEM</Text>
                    </TouchableOpacity>
                  </View>
                )}
                
                <View style={{ marginTop: 15 }}>
                  <TouchableOpacity onPress={handleStripePayment} disabled={isPaying} style={[ styles.mainBtn, { backgroundColor: '#635BFF' } ]}>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>{isPaying ? 'POVEZIVANJE...' : 'PLATI KARTICOM (Stripe)'}</Text>
                  </TouchableOpacity>
                </View>
                
                <TouchableOpacity onPress={() => setCheckoutStep(3)} style={{ marginTop: 25, marginBottom: 30 }}>
                  <Text style={{ textAlign: 'center', textDecorationLine: 'underline' }}>Nazad na pregled</Text>
                </TouchableOpacity>
              </View>
            )}
            
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* DRŽAVE MODAL */}
      <Modal visible={isCountryPickerOpen} animationType="fade" transparent>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerWindow}>
            <View style={styles.pickerHeader}>
              <Text style={{ fontWeight: 'bold', fontSize: 18 }}>ODABERI DRŽAVU</Text>
              <TouchableOpacity onPress={() => setIsCountryPickerOpen(false)}>
                <X size={28} color="black" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {WORLD_COUNTRIES.map((c) => (
                <TouchableOpacity key={c.name} style={styles.pickerItem} onPress={() => { 
                  setCustomerInfo({ ...customerInfo, country: c.name, phonePrefix: c.code }); 
                  setIsCountryPickerOpen(false); 
                  if (!c.isEu) setShippingMethodId('WORLD'); 
                  else if (shippingMethodId === 'WORLD') setShippingMethodId('POSTA'); 
                }}>
                  <Text style={{ fontSize: 16, fontWeight: customerInfo.country === c.name ? 'bold' : '400', color: customerInfo.country === c.name ? '#007AFF' : '#000' }}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* PREDBROJ TELEFONA MODAL */}
      <Modal visible={isPhonePrefixPickerOpen} animationType="fade" transparent>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerWindow}>
            <View style={styles.pickerHeader}>
              <Text style={{ fontWeight: 'bold', fontSize: 18 }}>ODABERI PREDBROJ</Text>
              <TouchableOpacity onPress={() => setIsPhonePrefixPickerOpen(false)}>
                <X size={28} color="black" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {WORLD_COUNTRIES.map((c) => (
                <TouchableOpacity key={c.name} style={styles.pickerItem} onPress={() => { 
                  setCustomerInfo({ ...customerInfo, phonePrefix: c.code }); 
                  setIsPhonePrefixPickerOpen(false); 
                }}>
                  <Text style={{ fontSize: 16, fontWeight: customerInfo.phonePrefix === c.code ? 'bold' : '400', color: customerInfo.phonePrefix === c.code ? '#007AFF' : '#000' }}>{c.name} ({c.code})</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={isSizePickerOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 20, paddingBottom: 40, maxHeight: '60%' }}>
            <View style={{ width: 40, height: 5, backgroundColor: '#e0e0e0', borderRadius: 10, alignSelf: 'center', marginBottom: 15 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
              <Text style={{ fontSize: 20, fontWeight: '900' }}>Odaberi varijantu</Text>
              <TouchableOpacity onPress={() => setIsSizePickerOpen(false)}>
                <X color="#999" size={24} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
        {selectedProduct && ensureVariants(selectedProduct)
              .filter(v => v.color === selectedColor || selectedColor === '' || v.color === 'DEFAULT' || v.color === 'Standard')
              .map((v) => {
                const isSelected = selectedVariantKey === v.key;
                const isOutOfStock = v.stock <= 0;
                
                return (
                  <TouchableOpacity
                    key={v.key}
                    disabled={isOutOfStock}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 18,
                      paddingHorizontal: 16,
                      marginBottom: 10,
                      borderRadius: 12,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? '#111' : (isOutOfStock ? '#f0f0f0' : '#ddd'),
                      backgroundColor: isSelected ? '#f9f9f9' : (isOutOfStock ? '#fafafa' : '#fff'),
                    }}
                    onPress={() => {
                      setSelectedVariantKey(v.key);
                      setIsSizePickerOpen(false); 
                    }}
                  >
                    <View>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: isSelected ? '900' : '600',
                          color: isOutOfStock ? '#aaa' : '#000',
                          letterSpacing: 0.5
                        }}
                      >
                        {v.size} {v.color !== 'DEFAULT' && v.color !== 'Standard' ? `  |  Boja: ${v.color}` : ''}
                      </Text>
                      {isSelected && (
                        <Text style={{ fontSize: 12, color: '#2b6cb0', marginTop: 4, fontWeight: 'bold' }}>
                          ✓ Trenutno odabrano
                        </Text>
                      )}
                    </View>

                    <View style={{ alignItems: 'flex-end' }}>
                      {isOutOfStock ? (
                        <View style={{ backgroundColor: '#fff5f5', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#feb2b2' }}>
                           <Text style={{ fontWeight: 'bold', color: '#e53e3e', fontSize: 12 }}>
                             Trenutno nema na stanju
                           </Text>
                        </View>
                      ) : (
                        <ChevronRight color={isSelected ? "#111" : "#999"} size={20} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {isPaying && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5, 5, 5, 0.90)', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }]}>
          <ActivityIndicator size="large" color="#D4AF37" />
          <Text style={{ color: '#D4AF37', fontSize: 18, fontWeight: 'bold', marginTop: 25, letterSpacing: 2 }}>OBRADA PLAĆANJA...</Text>
        </View>
      )}
{/* --- LIGHTBOX ZA SLIKU (ABOUT YOU STIL) --- */}
      <Modal visible={lightboxImg !== null} transparent={true} animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' }}>
          <TouchableOpacity 
            style={{ position: 'absolute', top: 40, right: 20, zIndex: 10, padding: 15 }} 
            onPress={() => setLightboxImg(null)}
          >
            <X size={35} color="#fff" />
          </TouchableOpacity>
          {lightboxImg && (
            <Image 
              source={{ uri: lightboxImg }} 
              style={{ width: '95%', height: '80%', borderRadius: 8 }} 
              resizeMode="contain" 
            />
          )}
        </View>
      </Modal>
      {showSplash && (
        <Animated.View style={[styles.splashScreen, { opacity: fadeAnim }]}>
          <Image source={Platform.OS === 'web' ? require('../../assets/images/logo-web.jpg') : require('../../assets/images/logo.jpg')} style={styles.logoModeLuxe} resizeMode="cover" />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  splashScreen: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99999,
    elevation: 99999,
  },
  logoModeLuxe: {
    width: '100%',
    height: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 32,
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
  },
  logo: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 4,
    marginTop: 6,
  },
  outlinedContainer: {
    borderWidth: 1,
    borderColor: '#000',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    marginBottom: 15,
    backgroundColor: '#fff',
  },
  outlinedLabel: {
    fontSize: 11,
    color: '#555',
    marginBottom: 2,
  },
  outlinedInput: {
    fontSize: 16,
    color: '#000',
    paddingVertical: 4,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
    color: '#333',
  },
  countryPickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
    marginBottom: 15,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerWindow: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 20,
    maxHeight: '80%',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
    paddingBottom: 15,
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderColor: '#f9f9f9',
  },
  badge: {
    position: 'absolute',
    right: -5,
    top: -5,
    backgroundColor: 'red',
    borderRadius: 9,
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  heroBox: {
    width: '100%',
    height: 250,
  },
  heroOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroSubText: {
    color: '#fff',
    fontSize: 12,
    letterSpacing: 2,
  },
  heroMainText: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 10,
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#888',
    marginBottom: 8,
  },
  dropdownBtn: {
    height: 48,
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 10,
    backgroundColor: '#fafafa',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  dropdownArrow: {
    fontSize: 18,
    color: '#666',
  },
  dropdownOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dropdownBox: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
  },
  dropdownTitle: {
    fontWeight: 'bold',
    marginBottom: 10,
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  dropdownItemActive: {
    backgroundColor: '#f2f2f2',
  },
  dropdownItemText: {
    fontSize: 14,
  },
  dropdownItemTextActive: {
    fontWeight: 'bold',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
    justifyContent: 'space-between',
  },
  card: {
    width: cardWidth,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 12,
    backgroundColor: '#fff',
    padding: 8,
  },
  imgWrap: {
    width: '100%',
    height: 200,
    backgroundColor: '#f9f9f9',
    borderRadius: 10,
  },
  img: {
    width: '100%',
    height: '100%',
  },
  bText: {
    fontSize: 10,
    color: '#aaa',
    fontWeight: 'bold',
    marginTop: 10,
  },
  nText: {
    fontSize: 15,
    fontWeight: '600',
  },
  catText: {
    fontSize: 11,
    color: '#666',
    marginTop: 2,
  },
  pText: {
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  adminSection: {
    marginBottom: 30,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#888',
    marginBottom: 10,
  },
  input: {
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
    padding: 12,
    marginBottom: 15,
  },
  mainBtn: {
    backgroundColor: '#000',
    padding: 18,
    alignItems: 'center',
    borderRadius: 5,
  },
  invItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  cartItem: {
    flexDirection: 'row',
    padding: 15,
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
    alignItems: 'center',
  },
  cartThumb: {
    width: 50,
    height: 50,
    borderRadius: 5,
  },
  cartFooter: {
    padding: 20,
  },
  fakeCard: {
    padding: 14,
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
    marginVertical: 10,
  },
  orderCard: {
    backgroundColor: '#fff',
    padding: 25,
    borderRadius: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  orderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: '#D4AF37',
  },
  orderThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  ctaBox: {
    padding: 18,
    paddingBottom: 10,
  },
  ctaText: {
    textAlign: 'center',
    color: '#111',
    fontWeight: '600',
  },
  legalFooter: {
    paddingHorizontal: 14,
    paddingBottom: 28,
  },
  legalTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#888',
    marginBottom: 10,
    textAlign: 'center',
  },
  legalRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  legalBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: '#fafafa',
  },
  legalBtnText: {
    textAlign: 'center',
    fontSize: 12,
  },
  legalTab: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#fafafa',
    marginRight: 10,
  },
  legalTabActive: {
    borderColor: '#000',
    backgroundColor: '#fff',
  },
  legalTabText: {
    fontSize: 12,
    color: '#444',
  },
  legalTabTextActive: {
    fontWeight: 'bold',
    color: '#000',
  },
  legalText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#111',
    paddingBottom: 20,
  },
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
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 5,
  },
  checkoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  checkoutTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  thumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 10,
    marginRight: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#fafafa',
  },
  thumbWrapActive: {
    borderColor: '#000',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D4AF37',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fafafa',
  },
  qtyText: {
    width: 40,
    textAlign: 'center',
    fontWeight: 'bold',
  },
  trashBtn: {
    marginLeft: 12,
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D4AF37',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  wishItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderColor: '#D4AF37',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#fafafa',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: {
    flex: 1,
    height: 46,
    fontWeight: 'bold',
  },
  variantPill: {
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#fafafa',
  },
  variantPillActive: {
    borderColor: '#000',
    backgroundColor: '#fff',
  },
  variantPillText: {
    fontSize: 12,
    color: '#444',
  },
  variantPillTextActive: {
    fontWeight: 'bold',
    color: '#000',
  },
  shipRow: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 10,
    backgroundColor: '#fafafa',
    marginBottom: 8,
  },
  shipRowActive: {
    borderColor: '#000',
    backgroundColor: '#fff',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 10,
  },
  checkBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#999',
    backgroundColor: '#fff',
  },
  checkBoxActive: {
    backgroundColor: '#111',
    borderColor: '#111',
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    color: '#111',
  },
  statBox: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  adminCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  uraTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dd6b20',
    backgroundColor: '#fffaf0',
    alignItems: 'center'
  },
  uraTabActive: {
    backgroundColor: '#dd6b20'
  },
  uraTabText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#dd6b20'
  },
  uraTabTextActive: {
    color: '#fff'
  }
});