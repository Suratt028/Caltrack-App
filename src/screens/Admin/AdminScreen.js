import { createAdminSession, createLogInspector } from './adminSession';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Platform, ScrollView, View, Modal, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/AppText';
import { TextInput } from '../../components/AppTextInput';
import { API_BASE_URL } from '../../config';
import { fetchWithTimeout } from '../../services/atlasService';
import { clearAuthTokens, loadAdminToken, saveAdminToken } from '../../services/authStorage';
import { useApp } from '../../context/AppContext';
import { colors } from '../../theme/colors';
import styles from '../../style/screens/AdminScreenStyles';
import { EMPTY_FOOD, FOOD_FIELDS, isNumberField, foodToForm, foodFormError, newFoodBody, changedFoodFields } from './foodForm';

// Import Shared Helpers/Components (ถอย 2 ชั้น)
import { Title, Stat, Card, Badge, WideTable, adminRequest } from '../../components/admin/AdminCommon';
import { thaiDateNumeric } from '../../utils/thaiDate';
import { confirmAsync } from '../../utils/confirm';
import { entryClock } from '../../utils/logEntry';
import useDeviceLayout from '../../utils/useDeviceLayout';

import { MEAL_LABEL } from '../../components/MealChips';

// Import Sub-pages (ถอย 2 ชั้น)
import AiScan from '../../components/admin/AiScan';
import Reports from '../../components/admin/Reports';
import Settings from '../../components/admin/Settings';
import Announcements from '../../components/admin/Announcements';
import Support from '../../components/admin/Support';

const NAV = [
  ['dashboard', 'Overview'],
  ['users', 'Users'],
  ['foods', 'Food database'],
  ['ai', 'AI Scan'],
  ['reports', 'Reports'],
  ['announcements', 'Announcements'],
  ['settings', 'Settings'],
  ['support', 'Support'],
];

export default function AdminScreen() {
  const { logout: clearAppSession, user } = useApp();
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const current = useRef(null);
  const generation = useRef(0);

  function start(token) {
    current.current?.close();
    const next = createAdminSession(token, adminRequest, async () => {
      const id = ++generation.current;
      current.current = null;
      setReady(false);
      setSession(null);
      setNotice('เซสชันแอดมินหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่');
      try { await saveAdminToken(null); } catch {}
      if (id === generation.current) setReady(true);
    });
    current.current = next;
    setSession(next);
  }

  useEffect(() => {
    const id = ++generation.current;
    loadAdminToken().catch(() => null).then(saved => {
      if (id !== generation.current) return;
      if (saved) start(saved);
      setReady(true);
    });
    return () => {
      generation.current++;
      current.current?.close();
    };
  }, []);

  async function login(token) {
    const id = ++generation.current;
    try { await saveAdminToken(token); } catch {}
    if (id === generation.current) start(token);
  }

  async function logout() {
    const id = ++generation.current;
    current.current?.close();
    current.current = null;
    setSession(null);
    setReady(false);
    setNotice('');
    try { await clearAuthTokens(); } catch {}
    try {
      await clearAppSession();
      if (Platform.OS === 'web') window.location.href = '/';
    } catch {
      if (id === generation.current) setNotice('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      if (id === generation.current) setReady(true);
    }
  }

  if (!ready) return <View style={styles.login}><ActivityIndicator color={colors.primary} /></View>;
  if (!session) return <AdminLogin notice={notice} onLoggedIn={login} onExit={logout} />;
  return <AdminConsole session={session} user={user} logout={logout} />;
}

// Unmount all private state, including child tabs and forms, on session end.
function AdminConsole({ session, user, logout }) {
  const { request: send } = session;
  // The fixed sidebar and wide tables only fit from desktop width up.
  const { isDesktop } = useDeviceLayout();
  const foodRequest = useRef(0);
  const [page, setPage] = useState('dashboard');
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [userTotal, setUserTotal] = useState(0);
  const [globalSearch, setGlobalSearch] = useState('');
  const [userSearch, setUserSearch] = useState({ text: '', id: 0 });
  const [foods, setFoods] = useState([]);
  const [query, setQuery] = useState('');
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const [foodForm, setFoodForm] = useState(EMPTY_FOOD);
  const [editingFood, setEditingFood] = useState(null); // null: the form adds a food
  const [savingFood, setSavingFood] = useState(false);
  const [foodNotice, setFoodNotice] = useState('');
  const contentScroll = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Top bar search: "food: ..." searches the food database, anything else searches users.
  function runGlobalSearch() {
    const text = globalSearch.trim();
    if (!text) return;
    const foodMatch = text.match(/^(food|อาหาร)\s*:\s*(.*)$/i);
    if (foodMatch) {
      setQuery(foodMatch[2].trim());
      setPage('foods');
    } else {
      setUserSearch({ text, id: Date.now() });
      setPage('users');
    }
    setGlobalSearch('');
  }

  // Answers to an older search are dropped, so fast typing can't show stale rows.
  async function loadFoods() {
    const request = ++foodRequest.current;
    const search = query.trim() ? `q=${encodeURIComponent(query.trim())}&` : '';
    const data = await send(`/admin/foods?${search}limit=100`);
    if (request === foodRequest.current) setFoods(data.foods || []);
  }

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const [overview, userData] = await Promise.all([
        send('/admin/overview'),
        send('/admin/users'),
        loadFoods(),
      ]);
      setSummary(overview);
      setUsers(userData.users || []);
      setUserTotal(userData.total ?? (userData.users || []).length);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    if (page === 'foods') {
      const timer = setTimeout(() => {
        loadFoods().catch((requestError) => setError(requestError.message));
      }, 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [query, page, session]);

  async function removeFood(foodId) {
    setFoodNotice('');
    if (!foodId) return setError('รายการนี้ไม่มี Food ID จึงลบผ่านหน้านี้ไม่ได้');
    if (!(await confirmAsync({ title: `ลบอาหาร ${foodId} ออกจากฐานข้อมูลใช่หรือไม่?`, confirmLabel: 'ลบ' }))) return;
    try {
      await send(`/admin/foods/${encodeURIComponent(foodId)}`, { method: 'DELETE' });
      if (editingFood?.foodId === foodId) closeFoodForm();
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  // Closing an edit forgets it; a half-typed new food is kept for the next time.
  function closeFoodForm() {
    setError('');
    setFoodFormOpen(false);
    if (editingFood) {
      setEditingFood(null);
      setFoodForm(EMPTY_FOOD);
    }
  }

  function editFood(food) {
    setFoodNotice('');
    if (!food.foodId) return setError('รายการนี้ไม่มี Food ID จึงแก้ไขผ่านหน้านี้ไม่ได้');
    setError('');
    setEditingFood(food);
    setFoodForm(foodToForm(food));
    setFoodFormOpen(true);
    // The form is above the table; the row may be far below it.
    contentScroll.current?.scrollTo({ y: 0, animated: false });
  }

  async function saveFood() {
    setError('');
    setFoodNotice('');
    const invalid = foodFormError(foodForm);
    if (invalid) return setError(invalid);
    const body = editingFood ? changedFoodFields(editingFood, foodForm) : newFoodBody(foodForm);
    if (editingFood && !Object.keys(body).length) return setError('ยังไม่ได้เปลี่ยนค่าใด');
    setSavingFood(true);
    try {
      if (editingFood) {
        const { food } = await send(`/admin/foods/${encodeURIComponent(editingFood.foodId)}`, { method: 'PATCH', body: JSON.stringify(body) });
        // Changed in place: the row stays where the admin left it, even if its new name no longer matches the search.
        setFoods((current) => current.map((row) => (row.foodId === food.foodId ? food : row)));
        setFoodNotice(`บันทึกการแก้ไข ${food.nameTh} แล้ว`);
        setEditingFood(null);
      } else {
        await send('/admin/foods', { method: 'POST', body: JSON.stringify(body) });
        setFoodNotice(`เพิ่ม ${body.nameTh} แล้ว`);
        await refresh();
      }
      setFoodForm(EMPTY_FOOD);
      setFoodFormOpen(false);
    } catch (requestError) {
      const reason = requestError.status === 404 ? 'ไม่พบอาหารนี้ในฐานข้อมูล อาจถูกลบไปแล้ว' : requestError.message;
      setError(`บันทึกไม่สำเร็จ: ${reason}`);
    } finally {
      setSavingFood(false);
    }
  }

  const navItem = ([key, label]) => (
    <Pressable
      key={key}
      onPress={() => setPage(key)}
      accessibilityRole="tab"
      accessibilityState={{ selected: page === key }}
      style={[styles.nav, page === key && styles.navActive, !isDesktop && { marginBottom: 0 }]}
    >
      <Text style={[styles.navText, page === key && styles.navTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.shell, !isDesktop && styles.shellCompact]}>
      {isDesktop ? (
        <View style={styles.sidebar}>
          <Text style={styles.brand}>CalTrack <Text style={styles.brandSub}>Admin</Text></Text>
          {NAV.slice(0, 6).map(navItem)}
          <View style={styles.separator} />
          {NAV.slice(6).map(navItem)}
          <Text style={styles.version}>CalTrack Admin v1.0</Text>
        </View>
      ) : (
        <View style={styles.sidebarCompact}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.navRow}>
            {NAV.map(navItem)}
          </ScrollView>
        </View>
      )}

      <View style={styles.main}>
        <View style={[styles.topbar, !isDesktop && styles.topbarCompact]}>
          <TextInput
            value={globalSearch}
            onChangeText={setGlobalSearch}
            onSubmitEditing={runGlobalSearch}
            returnKeyType="search"
            placeholder="ค้นหาผู้ใช้ (ชื่อ/อีเมล) หรือ food: ชื่ออาหาร แล้วกด Enter"
            accessibilityLabel="ค้นหาผู้ใช้หรืออาหาร"
            style={[styles.search, !isDesktop && styles.searchCompact]}
          />
          <View style={styles.admin}>
            {isDesktop && <Text style={styles.avatar}>A</Text>}
            {isDesktop && <Text style={styles.adminName}>{(user?.role === 'admin' && user.displayName) || 'Administrator'}</Text>}
            <Pressable onPress={logout} accessibilityRole="button" hitSlop={8} style={styles.textButton}>
              <Text style={styles.logout}>Sign out</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView ref={contentScroll} contentContainerStyle={[styles.content, !isDesktop && styles.contentCompact]}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {busy ? <ActivityIndicator color={colors.primary} /> : null}

          {page === 'dashboard' && <Dashboard summary={summary} onFoods={() => setPage('foods')} />}
          {page === 'users' && (
            <Users
              key={userSearch.id}
              initialQuery={userSearch.text}
              users={users}
              userTotal={userTotal}
              send={send}
              onRefresh={() => refresh()}
            />
          )}
          {page === 'foods' && (
            <Foods
              foods={foods}
              query={query}
              setQuery={setQuery}
              removeFood={removeFood}
              foodForm={foodForm}
              setFoodForm={setFoodForm}
              foodFormOpen={foodFormOpen}
              openFoodForm={() => { setFoodNotice(''); setFoodFormOpen(true); }}
              closeFoodForm={closeFoodForm}
              editFood={editFood}
              editingFood={editingFood}
              saveFood={saveFood}
              saving={savingFood}
              notice={foodNotice}
            />
          )}

          {/* Existing JSON tabs forward their token prop to adminRequest. */}
          {page === 'ai' && <AiScan token={session} />}
          {page === 'reports' && <Reports session={session} />}
          {page === 'announcements' && <Announcements token={session} />}
          {page === 'settings' && <Settings token={session} />}
          {page === 'support' && <Support session={session} />}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function AdminLogin({ notice, onLoggedIn, onExit }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');

  const submit = async () => {
    if (!email.trim() || !password || submitting) return;
    setSubmitting(true);
    setLoginError('');
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token) throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
      setPassword('');
      await onLoggedIn(data.token);
    } catch (err) {
      setLoginError(err.message === 'invalid admin credentials' ? 'อีเมลหรือรหัสผ่านแอดมินไม่ถูกต้อง' : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.login}>
      <Card style={styles.loginCard}>
        <Text style={[styles.eyebrow, { marginTop: 0 }]}>CALTRACK ADMIN</Text>
        <Text style={styles.loginTitle}>เข้าสู่ระบบผู้ดูแล</Text>
        {notice ? <Text style={[styles.detail, { marginTop: 8 }]}>{notice}</Text> : null}
        <View style={{ gap: 10, marginTop: 20 }}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="อีเมลแอดมิน"
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.formInput, styles.formInputStacked]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="รหัสผ่าน"
            secureTextEntry
            onSubmitEditing={submit}
            style={[styles.formInput, styles.formInputStacked]}
          />
        </View>
        {loginError ? <Text style={[styles.error, { marginTop: 12, marginBottom: 0 }]}>{loginError}</Text> : null}
        <Pressable
          style={[styles.primary, { opacity: submitting ? 0.6 : 1 }]}
          onPress={submit}
          disabled={submitting}
        >
          <Text style={styles.primaryText}>{submitting ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}</Text>
        </Pressable>
        <Pressable disabled={submitting} onPress={onExit} style={[styles.textButton, { alignSelf: 'center' }]}>
          <Text style={styles.link}>กลับไปหน้าแอป</Text>
        </Pressable>
      </Card>
    </View>
  );
}

const WEEKDAY_LABELS = ['Su', 'M', 'T', 'W', 'Th', 'F', 'Sa'];

function Dashboard({ summary, onFoods }) {
  const daily = summary?.daily || [];
  const maxLogs = Math.max(1, ...daily.map((day) => day.logs));
  return (
    <>
      <Title name="System overview" detail={`CalTrack activity as of ${thaiDateNumeric(new Date())}`} />
      <View style={styles.alert}>
        <Text style={styles.alertText}>!</Text>
        <Text style={styles.alertText}>Review Gemini API status and system data from the AI Scan section.</Text>
      </View>
      <View style={styles.grid}>
        <Stat key="users" icon="U" value={summary?.users} label="Total users" tone="green" />
        <Stat key="logs" icon="F" value={summary?.logs} label="Food logs" tone="tan" />
        <Stat key="foods" icon="D" value={summary?.foods} label="Food records" tone="blue" />
        <Stat key="recent" icon="N" value={summary?.newUsers7d} label="New users (7 days)" tone="coral" />
      </View>
      <View style={styles.columns}>
        <Card>
          <Text style={styles.sectionTitle}>Food logs in the last 7 days</Text>
          {daily.length === 0 ? (
            <Text style={styles.emptyText}>ยังไม่มีข้อมูล</Text>
          ) : (
            <View style={styles.bars}>
              {daily.map((day, index) => (
                <View style={styles.barColumn} key={day.date}>
                  <Text style={styles.barLabel}>{day.logs}</Text>
                  <View
                    style={[
                      styles.bar,
                      index === daily.length - 1 && styles.barActive,
                      // Keep empty days visible as a thin stub.
                      { height: `${Math.max((day.logs / maxLogs) * 80, 2)}%` },
                    ]}
                  />
                  <Text style={styles.barLabel}>{WEEKDAY_LABELS[new Date(`${day.date}T12:00:00`).getDay()]}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.footnote}>
            ผู้ใช้ที่บันทึกอาหารวันนี้: {daily.length ? daily[daily.length - 1].activeUsers : '-'} คน
          </Text>
        </Card>
        <Card>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <Text style={styles.activity}>Users: {summary?.users ?? '-'}</Text>
          <Text style={styles.activity}>Food records: {summary?.foods ?? '-'}</Text>
          <Text style={styles.activity}>Food logs: {summary?.logs ?? '-'}</Text>
          <Pressable onPress={onFoods} style={styles.textButton}><Text style={styles.link}>Open food database -&gt;</Text></Pressable>
        </Card>
      </View>
    </>
  );
}

function Users({ initialQuery = '', users, userTotal, send, onRefresh }) {
  const [userQuery, setUserQuery] = useState(initialQuery);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUser, setNewUser] = useState({ email: '', password: '', displayName: '', role: 'user' });

  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({ displayName: '', password: '', role: 'user' });

  const [inspectingUser, setInspectingUser] = useState(null);
  const [userLogs, setUserLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [actionError, setActionError] = useState('');
  // Searching goes to the server so it covers every account, not just the first page.
  const [searchResult, setSearchResult] = useState(null);
  const [searching, setSearching] = useState(false);

  const trimmedQuery = userQuery.trim();
  useEffect(() => {
    if (!trimmedQuery) {
      setSearchResult(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await send(`/admin/users?q=${encodeURIComponent(trimmedQuery)}&limit=500`);
        if (!cancelled) setSearchResult({ users: data.users || [], total: data.total ?? 0 });
      } catch (err) {
        if (!cancelled) setActionError(err.message || 'ค้นหาผู้ใช้ไม่สำเร็จ');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, send, users]);

  const filteredUsers = searchResult ? searchResult.users : users;
  const totalMatching = searchResult ? searchResult.total : userTotal;
  const admins = filteredUsers.filter((user) => user.role === 'admin');
  const regularUsers = filteredUsers.filter((user) => user.role !== 'admin');

  const handleCreateUser = async () => {
    setActionError('');
    try {
      await send('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ email: '', password: '', displayName: '', role: 'user' });
      setAddUserOpen(false);
      onRefresh();
    } catch (err) {
      setActionError(err.message || 'ไม่สามารถเพิ่มผู้ใช้ได้');
    }
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    setEditForm({ displayName: user.displayName || '', password: '', role: user.role || 'user' });
    setActionError('');
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setActionError('');
    try {
      await send(`/admin/users/${editingUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      setEditingUser(null);
      onRefresh();
    } catch (err) {
      setActionError(err.message || 'ไม่สามารถแก้ไขข้อมูลได้');
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!(await confirmAsync({
      title: 'ลบผู้ใช้นี้ใช่หรือไม่?',
      message: 'ข้อมูลโปรไฟล์ บันทึกอาหาร และน้ำหนักของผู้ใช้จะถูกลบด้วย',
      confirmLabel: 'ลบ',
    }))) return;
    setActionError('');
    try {
      await send(`/admin/users/${userId}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setActionError(err.message || 'ไม่สามารถลบผู้ใช้ได้');
    }
  };

  const [inspector] = useState(createLogInspector);
  useEffect(() => () => inspector.cancel(), [inspector]);
  const closeLogs = () => {
    inspector.cancel();
    setInspectingUser(null);
    setUserLogs([]);
  };
  const handleInspectLogs = (user) => {
    setInspectingUser(user);
    setLoadingLogs(true);
    setLogsError('');
    setUserLogs([]);
    inspector.load(() => send(`/admin/users/${user._id}/logs`), ({ logs, error }) => {
      if (error) setLogsError(error.message || 'ไม่สามารถดึงบันทึกอาหารได้');
      else setUserLogs(logs);
      setLoadingLogs(false);
    });
  };

  const renderUserRows = (list, isAdmin = false) =>
    list.map((user) => (
      <View style={styles.tableRow} key={String(user._id)}>
        {!isAdmin ? (
          <Pressable onPress={() => handleInspectLogs(user)} style={[styles.textButton, { flex: 1 }]}>
            <Text style={[styles.tableCell, styles.strong, { flexGrow: 0, flexBasis: 'auto', color: colors.primary, textDecorationLine: 'underline' }]}>
              {user.displayName || 'Unnamed'} 🔍
            </Text>
          </Pressable>
        ) : (
          <Text style={[styles.tableCell, styles.strong, { flex: 1 }]}>
            {user.displayName || 'Unnamed'}
          </Text>
        )}
        <Text style={styles.tableCell}>{user.email}</Text>
        <Text style={styles.tableCell}>{user.createdAt ? thaiDateNumeric(user.createdAt) : '-'}</Text>
        <Text style={styles.tableCell}>
          <Badge color={user.role === 'admin' ? 'blue' : 'green'}>{user.role || 'user'}</Badge>
        </Text>
        <View style={[styles.tableCell, { flexDirection: 'row', gap: 8 }]}>
          <Pressable onPress={() => handleOpenEdit(user)} style={styles.textButton}>
            <Text style={{ color: colors.skyDark, fontWeight: '600', fontSize: 13 }}>แก้ไข</Text>
          </Pressable>
          {!isAdmin && (
            <Pressable onPress={() => handleInspectLogs(user)} style={styles.textButton}>
              <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>ดูรายการอาหาร</Text>
            </Pressable>
          )}
          <Pressable onPress={() => handleDeleteUser(user._id)} style={styles.textButton}>
            <Text style={styles.delete}>ลบ</Text>
          </Pressable>
        </View>
      </View>
    ));

  const table = (title, list, emptyMessage, isAdmin = false) => (
    <Card style={{ flexBasis: 'auto' }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <WideTable>
      <View style={styles.tableHead}>
        <Text style={[styles.tableCell, { flex: 1 }]}>{isAdmin ? 'Name' : 'Name (Click to inspect)'}</Text>
        <Text style={styles.tableCell}>Email</Text>
        <Text style={styles.tableCell}>Joined</Text>
        <Text style={styles.tableCell}>Role</Text>
        <Text style={styles.tableCell}>Actions</Text>
      </View>
      {list.length > 0 ? renderUserRows(list, isAdmin) : <Text style={styles.emptyText}>{emptyMessage}</Text>}
      </WideTable>
      <Text style={styles.footnote}>Showing {list.length} records from API.</Text>
    </Card>
  );

  return (
    <>
      <Title name="User management" detail="จัดการ บัญชีผู้ใช้ แอดมิน และตรวจสอบบันทึกอาหารของผู้ใช้" />

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

      <View style={[styles.filterRow, { flexWrap: 'wrap' }]}>
        <TextInput
          value={userQuery}
          onChangeText={setUserQuery}
          placeholder="Search name or email..."
          style={styles.filter}
        />
        <Pressable style={[styles.primarySmall, { paddingVertical: 10 }]} onPress={() => setAddUserOpen((open) => !open)}>
          <Text style={styles.primaryText}>{addUserOpen ? 'ปิดฟอร์ม' : '+ เพิ่มผู้ใช้ / แอดมินใหม่'}</Text>
        </Pressable>
      </View>

      {addUserOpen && (
        <Card style={{ flexBasis: 'auto', marginBottom: 16 }}>
          <Text style={styles.sectionTitle}>เพิ่มบัญชีผู้ใช้ / แอดมินใหม่</Text>
          <View style={styles.formGrid}>
            <TextInput
              placeholder="อีเมล (Email)"
              value={newUser.email}
              onChangeText={(val) => setNewUser((u) => ({ ...u, email: val }))}
              style={styles.formInput}
              keyboardType="email-address"
            />
            <TextInput
              placeholder="รหัสผ่าน (Password)"
              value={newUser.password}
              onChangeText={(val) => setNewUser((u) => ({ ...u, password: val }))}
              style={styles.formInput}
              secureTextEntry
            />
            <TextInput
              placeholder="ชื่อที่แสดง (Display Name)"
              value={newUser.displayName}
              onChangeText={(val) => setNewUser((u) => ({ ...u, displayName: val }))}
              style={styles.formInput}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable
                onPress={() => setNewUser((u) => ({ ...u, role: 'user' }))}
                style={[styles.roleButton, { backgroundColor: newUser.role === 'user' ? colors.primary : colors.border }]}
              >
                <Text style={{ color: newUser.role === 'user' ? colors.white : colors.ink }}>User</Text>
              </Pressable>
              <Pressable
                onPress={() => setNewUser((u) => ({ ...u, role: 'admin' }))}
                style={[styles.roleButton, { backgroundColor: newUser.role === 'admin' ? colors.skyDark : colors.border }]}
              >
                <Text style={{ color: newUser.role === 'admin' ? colors.white : colors.ink }}>Admin</Text>
              </Pressable>
            </View>
          </View>
          <Pressable style={[styles.primarySmall, { marginTop: 12 }]} onPress={handleCreateUser}>
            <Text style={styles.primaryText}>บันทึกผู้ใช้ใหม่</Text>
          </Pressable>
        </Card>
      )}

      {editingUser && (
        <Card style={{ flexBasis: 'auto', marginBottom: 16, borderColor: colors.sky, borderWidth: 1 }}>
          <Text style={styles.sectionTitle}>แก้ไขข้อมูลผู้ใช้: {editingUser.email}</Text>
          <View style={styles.formGrid}>
            <TextInput
              placeholder="ชื่อที่แสดงใหม่ (Display Name)"
              value={editForm.displayName}
              onChangeText={(val) => setEditForm((f) => ({ ...f, displayName: val }))}
              style={styles.formInput}
            />
            <TextInput
              placeholder="รหัสผ่านใหม่ (เว้นว่างไว้ถ้าไม่ต้องการเปลี่ยน)"
              value={editForm.password}
              onChangeText={(val) => setEditForm((f) => ({ ...f, password: val }))}
              style={styles.formInput}
              secureTextEntry
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable
                onPress={() => setEditForm((f) => ({ ...f, role: 'user' }))}
                style={[styles.roleButton, { backgroundColor: editForm.role === 'user' ? colors.primary : colors.border }]}
              >
                <Text style={{ color: editForm.role === 'user' ? colors.white : colors.ink }}>User</Text>
              </Pressable>
              <Pressable
                onPress={() => setEditForm((f) => ({ ...f, role: 'admin' }))}
                style={[styles.roleButton, { backgroundColor: editForm.role === 'admin' ? colors.skyDark : colors.border }]}
              >
                <Text style={{ color: editForm.role === 'admin' ? colors.white : colors.ink }}>Admin</Text>
              </Pressable>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable style={styles.primarySmall} onPress={handleSaveEdit}>
              <Text style={styles.primaryText}>บันทึกการเปลี่ยนแปลง</Text>
            </Pressable>
            <Pressable style={styles.textButton} onPress={() => setEditingUser(null)}>
              <Text style={{ color: colors.inkMuted }}>ยกเลิก</Text>
            </Pressable>
          </View>
        </Card>
      )}

      {searching ? <ActivityIndicator color={colors.primary} style={{ marginBottom: 12 }} /> : null}
      {totalMatching > filteredUsers.length ? (
        <Text style={[styles.footnote, { marginTop: 0, marginBottom: 12 }]}>
          แสดง {filteredUsers.length} จาก {totalMatching} บัญชี{trimmedQuery ? ' ที่ตรงกับคำค้น' : ' (ค้นหาด้วยชื่อหรืออีเมลเพื่อหาบัญชีที่เหลือ)'}
        </Text>
      ) : null}

      {table('Admin accounts', admins, 'No Admin accounts found.', true)}
      {table('Regular users', regularUsers, 'No regular users found.', false)}

      {/* Inspect Food Logs Modal */}
      {inspectingUser && (
        <Modal visible transparent animationType="fade" onRequestClose={closeLogs}>
          <View style={modalStyles.overlay}>
            <View style={modalStyles.container}>
              <View style={modalStyles.header}>
                <Text style={modalStyles.title}>
                  รายการอาหารของ: {inspectingUser.displayName || inspectingUser.email}
                </Text>
                <Pressable onPress={closeLogs} accessibilityRole="button" accessibilityLabel="ปิด" hitSlop={12} style={styles.textButton}>
                  <Text style={{ color: colors.ink, fontSize: 18, fontWeight: 'bold' }}>✕</Text>
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 400 }}>
                {loadingLogs ? (
                  <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
                ) : logsError ? (
                  <Text style={styles.error}>{logsError}</Text>
                ) : userLogs.length === 0 ? (
                  <Text style={{ padding: 16, color: colors.inkMuted, fontStyle: 'italic' }}>ผู้ใช้นี้ยังไม่มีบันทึกอาหาร</Text>
                ) : (
                  userLogs.map((log) => {
                    // Older rows only have the entry; newer ones copy its totals to the top level.
                    const entry = log.entry && typeof log.entry === 'object' ? log.entry : {};
                    const foodTitle = log.foodName || entry.name || 'อาหารที่ไม่ระบุชื่อ';
                    const kcal = Math.round(Number(log.kcal ?? entry.kcal) || 0);
                    const protein = Math.round(Number(log.protein ?? entry.protein) || 0);
                    const carbs = Math.round(Number(log.carbs ?? entry.carbs) || 0);
                    const fat = Math.round(Number(log.fat ?? entry.fat) || 0);
                    const meta = [thaiDateNumeric(log.dateKey ? `${log.dateKey}T12:00:00` : log.createdAt), MEAL_LABEL[entry.meal], entryClock(entry.time)];

                    return (
                      <View key={log._id} style={modalStyles.logRow}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={{ fontWeight: 'bold', color: colors.primary, fontSize: 14 }}>{foodTitle}</Text>
                          <Text style={{ fontSize: 12, color: colors.inkMuted }}>{meta.filter(Boolean).join(' · ')}</Text>
                        </View>
                        <Text style={{ fontSize: 13, color: colors.ink, marginTop: 4 }}>
                          พลังงาน: <Text style={{ fontWeight: 'bold', color: colors.carbStrong }}>{kcal} kcal</Text> | โปรตีน: {protein}g | คาร์บ: {carbs}g | ไขมัน: {fat}g
                        </Text>
                        {(Array.isArray(entry.items) ? entry.items : []).map((item, index) => (
                          <Text key={item.id || index} style={{ fontSize: 12, color: colors.inkMuted, marginTop: 2 }}>
                            • {item.name} {item.grams ? `${Math.round(Number(item.grams))} ก. ` : ''}({Math.round(Number(item.nutrition?.kcal) || 0)} kcal)
                          </Text>
                        ))}
                      </View>
                    );
                  })
                )}
              </ScrollView>

              <Pressable style={[styles.primarySmall, { marginTop: 12, alignSelf: 'flex-end' }]} onPress={closeLogs}>
                <Text style={styles.primaryText}>ปิด</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

function Foods({
  foods, query, setQuery, removeFood, foodForm, setFoodForm, foodFormOpen, openFoodForm, closeFoodForm,
  editFood, editingFood, saveFood, saving, notice,
}) {
  const updateField = (field, value) => setFoodForm((current) => ({ ...current, [field]: value }));
  return (
    <>
      <Title name="Food database" detail={`ฐานข้อมูลอาหารจริงจากระบบ MongoDB (${foods.length} รายการที่ค้นเจอ)`} />
      <View style={[styles.filterRow, { flexWrap: 'wrap' }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="ค้นหาชื่ออาหาร (ภาษาไทย หรือ English)..."
          style={styles.filter}
        />
        <Pressable
          style={[styles.primarySmall, { paddingVertical: 10 }]}
          onPress={foodFormOpen ? closeFoodForm : openFoodForm}
          disabled={saving}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{foodFormOpen ? 'Close form' : '+ Add food'}</Text>
        </Pressable>
      </View>

      {notice ? <Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text> : null}

      {foodFormOpen ? (
        <Card style={{ flexBasis: 'auto' }}>
          <Text style={styles.sectionTitle}>{editingFood ? `แก้ไขอาหาร ${editingFood.foodId}` : 'New food record'}</Text>
          <View style={styles.formGrid}>
            {FOOD_FIELDS.map(([field, label]) => {
              const locked = saving || (field === 'foodId' && Boolean(editingFood));
              return (
                <View key={field} style={styles.formField}>
                  <Text style={styles.formLabel}>{label}</Text>
                  <TextInput
                    // A new key per food puts the focus on the name again when another row is chosen.
                    key={editingFood?.foodId ?? 'new'}
                    autoFocus={field === 'nameTh' && Boolean(editingFood)}
                    value={foodForm[field]}
                    onChangeText={(value) => updateField(field, value)}
                    editable={!locked}
                    accessibilityLabel={label}
                    accessibilityState={{ disabled: locked }}
                    keyboardType={isNumberField(field) ? 'numeric' : 'default'}
                    style={[styles.formInput, styles.formInputStacked, locked && styles.formInputLocked]}
                  />
                </View>
              );
            })}
          </View>
          {editingFood ? <Text style={styles.formHint}>เว้นช่องตัวเลขว่าง = ไม่มีข้อมูล (ไม่ใช่ 0)</Text> : null}
          <View style={styles.filterRow}>
            <Pressable style={styles.primarySmall} onPress={saveFood} disabled={saving} accessibilityRole="button">
              <Text style={styles.primaryText}>{saving ? 'กำลังบันทึก...' : editingFood ? 'บันทึกการแก้ไข' : 'Save food'}</Text>
            </Pressable>
            {editingFood ? (
              <Pressable style={[styles.textButton, styles.formCancel]} onPress={closeFoodForm} disabled={saving} accessibilityRole="button">
                <Text style={{ color: colors.inkMuted }}>ยกเลิก</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
      ) : null}

      <Card style={{ flexBasis: 'auto' }}>
        <WideTable>
        <View style={styles.tableHead}>
          <Text style={styles.tableCell}>Food ID</Text>
          <Text style={styles.tableCell}>Name (TH / EN)</Text>
          <Text style={styles.tableCell}>kcal /100g</Text>
          <Text style={styles.tableCell}>Protein (g)</Text>
          <Text style={styles.tableCell}>Carbs (g)</Text>
          <Text style={styles.tableCell}>Fat (g)</Text>
          <Text style={[styles.tableCell, styles.actionCell]}>Action</Text>
        </View>

        {foods.length === 0 ? (
          <Text style={{ padding: 16, color: colors.inkMuted, fontStyle: 'italic' }}>ไม่พบรายการอาหารตามเงื่อนไขที่ค้นหา</Text>
        ) : (
          foods.map((food) => (
            <View style={styles.tableRow} key={String(food._id || food.foodId)}>
              <Text style={styles.tableCell}>{food.foodId || '-'}</Text>
              <View style={[styles.tableCell, { flex: 2 }]}>
                <Text style={styles.strong}>{food.nameTh || food.nameEn || '-'}</Text>
                {food.nameEn && food.nameTh ? <Text style={{ fontSize: 11, color: colors.inkMuted }}>{food.nameEn}</Text> : null}
              </View>
              <Text style={styles.tableCell}>{food.kcal ?? '-'}</Text>
              <Text style={styles.tableCell}>{food.protein_g ?? '-'}</Text>
              <Text style={styles.tableCell}>{food.carbAvailable_g ?? food.carbs ?? '-'}</Text>
              <Text style={styles.tableCell}>{food.fat_g ?? food.fat ?? '-'}</Text>
              <View style={[styles.tableCell, styles.actionCell, styles.rowActions]}>
                <Pressable
                  onPress={() => editFood(food)}
                  disabled={saving}
                  style={styles.textButton}
                  accessibilityRole="button"
                  accessibilityLabel={`แก้ไข ${food.nameTh || food.foodId}`}
                >
                  <Text style={styles.edit}>แก้ไข</Text>
                </Pressable>
                <Pressable
                  onPress={() => removeFood(food.foodId)}
                  disabled={saving}
                  style={styles.textButton}
                  accessibilityRole="button"
                  accessibilityLabel={`ลบ ${food.nameTh || food.foodId}`}
                >
                  <Text style={styles.delete}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
        </WideTable>
        <Text style={styles.footnote}>ข้อมูลอาหารดึงจาก MongoDB `foods` collection ตรงตามฐานข้อมูลจริง</Text>
      </Card>
    </>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  container: {
    width: '100%',
    maxWidth: 550,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 20,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  logRow: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 10,
  },
});
