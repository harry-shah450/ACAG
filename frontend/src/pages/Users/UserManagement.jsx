import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { usersApi } from '../../api/endpoints';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import { Spinner } from '../../components/common/Spinner';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { PUNJAB_DIVISIONS } from '../../constants/acag';
import {
  UserCog,
  Users,
  ShieldCheck,
  Plus,
  Search,
  X,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  LayoutGrid,
  List,
  MapPin,
  Shield,
  RefreshCw,
  Trash2
} from 'lucide-react';

const formatUser = (u) => {
  const fullName =
    (u.name && u.name.trim()) ||
    `${u.first_name || ''} ${u.last_name || ''}`.trim() ||
    u.username;
  const initials = encodeURIComponent(fullName);
  const role = 'ADMIN';
  return {
    id: u.id,
    name: fullName,
    username: u.username,
    role,
    email: u.email || '—',
    phone: u.phone || '—',
    division: u.division || 'Lahore',
    district: u.district || 'Lahore',
    status: u.is_active !== false ? 'Active' : 'Inactive',
    joinedDate: u.created_at ? u.created_at.split('T')[0] : '2026-10-04',
    avatar: `https://ui-avatars.com/api/?name=${initials}&background=064E3B&color=fff&bold=true&rounded=true`,
  };
};

export const UserManagement = () => {
  const { isAdmin, user: currentUser } = useAuth();
  const { isRTL } = useLanguage();
  const { showToast } = useDashboardData();
  const [usersList, setUsersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeStatusFilter, setActiveStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState('GRID');
  const [formError, setFormError] = useState('');

  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [emailStatus, setEmailStatus] = useState({ checking: false, checked: false, available: true, message: '' });
  const [usernameStatus, setUsernameStatus] = useState({ checking: false, checked: false, available: true, message: '' });

  const [newUserForm, setNewUserForm] = useState({
    name: '',
    username: '',
    role: 'ADMIN',
    email: '',
    phone: '',
    division: 'Lahore',
    password: '',
    confirmPassword: '',
  });

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await usersApi.getUsers({ page_size: 500, role: 'ADMIN' });
      const list = res?.data?.results || res?.results || (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));
      if (Array.isArray(list) && list.length > 0) {
        setUsersList(list.filter((u) => u.role === 'ADMIN').map(formatUser));
      } else {
        setUsersList([]);
      }
    } catch (err) {
      console.warn('Failed to load users from backend:', err);
      setUsersList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeStatusFilter, searchQuery]);

  useEffect(() => {
    if (!isAddUserModalOpen) return undefined;
    const rawEmail = newUserForm.email.trim().toLowerCase();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      setEmailStatus({ checking: false, checked: false, available: true, message: '' });
      return undefined;
    }

    const localMatch = usersList.some((u) => (u.email || '').trim().toLowerCase() === rawEmail);
    if (localMatch) {
      setEmailStatus({ checking: false, checked: true, available: false, message: 'This email is already taken.' });
      return undefined;
    }

    let cancelled = false;
    setEmailStatus({ checking: true, checked: false, available: true, message: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await usersApi.checkAvailability({ email: rawEmail });
        if (cancelled) return;
        const info = res?.data?.email;
        if (info?.checked) {
          setEmailStatus({ checking: false, checked: true, available: info.available, message: info.message });
        } else {
          setEmailStatus({ checking: false, checked: false, available: true, message: '' });
        }
      } catch {
        if (!cancelled) {
          setEmailStatus({ checking: false, checked: false, available: true, message: '' });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAddUserModalOpen, newUserForm.email, usersList]);

  useEffect(() => {
    if (!isAddUserModalOpen) return undefined;
    const rawUsername = newUserForm.username.trim();
    if (rawUsername.length < 2) {
      setUsernameStatus({ checking: false, checked: false, available: true, message: '' });
      return undefined;
    }

    const localMatch = usersList.some((u) => (u.username || '').trim().toLowerCase() === rawUsername.toLowerCase());
    if (localMatch) {
      setUsernameStatus({ checking: false, checked: true, available: false, message: 'This username is already taken.' });
      return undefined;
    }

    let cancelled = false;
    setUsernameStatus({ checking: true, checked: false, available: true, message: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await usersApi.checkAvailability({ username: rawUsername });
        if (cancelled) return;
        const info = res?.data?.username;
        if (info?.checked) {
          setUsernameStatus({ checking: false, checked: true, available: info.available, message: info.message });
        } else {
          setUsernameStatus({ checking: false, checked: false, available: true, message: '' });
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus({ checking: false, checked: false, available: true, message: '' });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAddUserModalOpen, newUserForm.username, usersList]);

  const totalUsers = usersList.length;
  const activeUsers = usersList.filter((u) => u.status === 'Active').length;
  const inactiveUsers = usersList.filter((u) => u.status !== 'Active').length;
  const divisionsCount = new Set(usersList.map((u) => u.division).filter(Boolean)).size;

  const filteredUsers = usersList.filter((u) => {
    if (activeStatusFilter !== 'ALL' && u.status !== activeStatusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!newUserForm.username?.trim()) {
      setFormError('Username (*) is required.');
      return;
    }
    if (!usernameStatus.available) {
      setFormError(usernameStatus.message || 'This username is already taken.');
      return;
    }
    if (!newUserForm.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newUserForm.email.trim())) {
      setFormError('Valid Email (*) is required.');
      return;
    }
    if (!emailStatus.available) {
      setFormError(emailStatus.message || 'This email is already taken.');
      return;
    }
    if (newUserForm.phone?.trim() && !isValidPakPhone(newUserForm.phone)) {
      setFormError(PAK_PHONE_ERROR);
      return;
    }
    if (!newUserForm.password || newUserForm.password.length < 8) {
      setFormError('Password (*) must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(newUserForm.password) || !/\d/.test(newUserForm.password) || !/[^A-Za-z0-9]/.test(newUserForm.password)) {
      setFormError('Password (*) must be at least 8 characters and include at least 1 uppercase letter, 1 digit, and 1 special character.');
      return;
    }
    if (newUserForm.confirmPassword !== newUserForm.password) {
      setFormError('Password and Confirm Password do not match.');
      return;
    }
    try {
      setSubmitting(true);
      const nameParts = (newUserForm.name || '').trim().split(/\s+/);
      const payload = {
        username: newUserForm.username.trim(),
        first_name: nameParts[0] || '',
        last_name: nameParts.slice(1).join(' '),
        role: newUserForm.role,
        email: newUserForm.email.trim().toLowerCase(),
        phone: newUserForm.phone.trim(),
        division: newUserForm.division,
        password: newUserForm.password,
      };
      await usersApi.createUser(payload);
      showToast(`Admin account created for @${payload.username}`);
      await fetchUsers();
      setIsAddUserModalOpen(false);
      setShowPassword(false);
      setShowConfirmPassword(false);
      setEmailStatus({ checking: false, checked: false, available: true, message: '' });
      setUsernameStatus({ checking: false, checked: false, available: true, message: '' });
      setNewUserForm({
        name: '',
        username: '',
        role: 'ADMIN',
        email: '',
        phone: '',
        division: 'Lahore',
        password: '',
        confirmPassword: '',
      });
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.entries(details)
              .map(([k, v]) => {
                const msg = Array.isArray(v) ? v[0] : v;
                return typeof msg === 'string' ? (k === 'non_field_errors' ? msg : `${k}: ${msg}`) : null;
              })
              .find(Boolean)
          : null;
      setFormError(firstErr || err?.response?.data?.message || err?.message || 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleUserStatus = async (userObj) => {
    try {
      if (userObj.status === 'Active') {
        await usersApi.deactivateUser(userObj.id);
        showToast(`Deactivated @${userObj.username}`);
      } else {
        await usersApi.activateUser(userObj.id);
        showToast(`Activated @${userObj.username}`);
      }
      await fetchUsers();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not update user status', 'error');
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    try {
      setDeletingUser(true);
      await usersApi.deleteUser(confirmDeleteUser.id);
      showToast(`Deleted @${confirmDeleteUser.username}.`);
      setConfirmDeleteUser(null);
      await fetchUsers();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to delete user account.', 'error');
    } finally {
      setDeletingUser(false);
    }
  };

  const getRoleBadge = () => 'bg-[#064E3B] text-white border-[#064E3B]';

  const formatRoleLabel = () => 'Admin';

  return (
    <div className="space-y-4">
      {/* Executive Header Strip */}
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-white tracking-tight">
              User & Access Control
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#047857] text-[#ECFDF5] border border-white/20 uppercase tracking-wider">
              Portal Administrators
            </span>
          </div>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            Create and manage Main Administrator user accounts across Punjab divisions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchUsers}
            title="Refresh Live Users"
            className="p-2 rounded-md bg-[#047857] border border-white/20 text-white hover:bg-[#047857]/80 transition cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setIsAddUserModalOpen(true);
            }}
            className="px-3.5 py-1.5 rounded-md bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add New User Account</span>
          </button>
        </div>
      </div>

      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#ECFDF5] text-[#064E3B] border border-[#A7F3D0] flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider block">Total Accounts</span>
            <span className="text-xl font-bold text-[#0F172A] block font-mono">{totalUsers} Users</span>
            <span className="text-[11px] text-[#15803D] font-semibold">Registered Admins</span>
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#DCFCE7] text-[#15803D] border border-[#A7F3D0] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider block">Active Admins</span>
            <span className="text-xl font-bold text-[#15803D] block font-mono">{activeUsers}</span>
            <span className="text-[11px] text-[#64748B]">Full Portal Access</span>
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] flex items-center justify-center shrink-0">
            <UserCog className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider block">Inactive Accounts</span>
            <span className="text-xl font-bold text-[#991B1B] block font-mono">{inactiveUsers}</span>
            <span className="text-[11px] text-[#64748B]">Deactivated Users</span>
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#DBEAFE] text-[#1D4ED8] border border-[#93C5FD] flex items-center justify-center shrink-0">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider block">Access Policy</span>
            <span className="text-xl font-bold text-[#1E40AF] block font-mono">{divisionsCount} Div.</span>
            <span className="text-[11px] text-[#1E40AF] font-semibold">Main Admin Role Only</span>
          </div>
        </div>
      </div>

      {/* Status Filter Tabs & Search Bar */}
      <div className="bg-white p-3.5 rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-[#64748B] absolute ${isRTL ? 'right-3' : 'left-3'} top-2`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, username, email, phone..."
            className={`w-full ${isRTL ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4 text-left'} py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] transition`}
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'All Accounts', count: usersList.length },
              { id: 'Active', label: 'Active', count: activeUsers },
              { id: 'Inactive', label: 'Inactive', count: inactiveUsers },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeStatusFilter === tab.id
                    ? 'bg-[#064E3B] text-white'
                    : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    activeStatusFilter === tab.id ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="h-5 w-[1px] bg-[#CBD5E1] mx-1 hidden sm:block" />

          <div className="flex items-center bg-[#F8FAFC] border border-[#CBD5E1] p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded transition cursor-pointer ${
                viewMode === 'GRID' ? 'bg-[#064E3B] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded transition cursor-pointer ${
                viewMode === 'TABLE' ? 'bg-[#064E3B] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main List: Loading Spinner, Grid, or Table View */}
      {loading && usersList.length === 0 ? (
        <div className="bg-white rounded-[8px] border border-[#CBD5E1] py-12">
          <Spinner
            size="md"
            message={isRTL ? 'صارف اکاؤنٹس لوڈ ہو رہے ہیں...' : 'Loading user accounts from database...'}
          />
        </div>
      ) : (
        <>
        {viewMode === 'GRID' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginateItems(filteredUsers, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((u) => (
            <div
              key={u.id}
              className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#064E3B] transition space-y-3.5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={u.avatar}
                      alt={u.name}
                      className="h-11 w-11 rounded-lg object-cover border border-[#CBD5E1]"
                    />
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A] leading-tight">{u.name}</h3>
                      <span className="text-xs text-[#64748B] font-medium">@{u.username}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border uppercase tracking-wider ${getRoleBadge(
                      u.role
                    )}`}
                  >
                    {formatRoleLabel(u.role)}
                  </span>
                </div>

                <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 text-[#475569]">
                    <MapPin className="h-3.5 w-3.5 text-[#064E3B] shrink-0" />
                    <span className="truncate">{u.division}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Mail className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                    <span className="truncate">{u.email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Phone className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                    <span>{u.phone || 'No phone provided'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${u.status === 'Active' ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                  <span className={`h-2 w-2 rounded-full ${u.status === 'Active' ? 'bg-[#15803D]' : 'bg-[#B91C1C]'}`} />
                  {u.status}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUserDetail(u)}
                    className="p-1.5 rounded-md bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#475569] hover:text-[#064E3B] transition cursor-pointer"
                    title="View Profile Details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                      u.status === 'Active'
                        ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] hover:bg-red-200'
                        : 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0] hover:bg-emerald-200'
                    }`}
                  >
                    {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                  {isAdmin && u.id !== currentUser?.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUser(u)}
                      className="p-1.5 rounded-md bg-white border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] transition cursor-pointer"
                      title="Delete User Account"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-[#064E3B] border-b border-[#E2E8F0] text-[11px] font-semibold text-white uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>User</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Role</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Contact</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Division / Territory</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Status</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#64748B] font-medium">
                      {isRTL ? 'کوئی صارف نہیں ملا۔' : 'No user accounts match your filter.'}
                    </td>
                  </tr>
                ) : paginateItems(filteredUsers, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((u) => (
                  <tr key={u.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <img src={u.avatar} alt={u.name} className="h-7 w-7 rounded-md object-cover border border-[#CBD5E1]" />
                        <div>
                          <span className="font-semibold text-[#0F172A] block">{u.name}</span>
                          <span className="text-[11px] text-[#64748B]">@{u.username}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border uppercase tracking-wider ${getRoleBadge(
                          u.role
                        )}`}
                      >
                        {formatRoleLabel(u.role)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">
                      <div>{u.email}</div>
                      <div className="text-[11px] text-[#64748B] font-mono">{u.phone}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#0F172A] font-medium">{u.division}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        u.status === 'Active'
                          ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]'
                          : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${u.status === 'Active' ? 'bg-[#15803D]' : 'bg-[#B91C1C]'}`} />
                        {u.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUserDetail(u)}
                          className="p-1.5 rounded-md bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#475569] hover:text-[#064E3B] transition cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u)}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                            u.status === 'Active'
                              ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] hover:bg-red-200'
                              : 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0] hover:bg-emerald-200'
                          }`}
                        >
                          {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                        {isAdmin && u.id !== currentUser?.id && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUser(u)}
                            className="p-1.5 rounded-md bg-white border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] transition cursor-pointer"
                            title="Delete User Account"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        <TablePagination
          totalItems={filteredUsers.length}
          currentPage={paginateItems(filteredUsers, currentPage, DEFAULT_PAGE_SIZE).currentPage}
          onPageChange={setCurrentPage}
          isRTL={isRTL}
          itemLabel="users"
          className="rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        />
        </>
      )}

      {/* Add User Modal */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl border border-[#CBD5E1]">
            <div className="flex justify-between items-center px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857] shrink-0">
              <h3 className="text-sm font-bold text-white">
                {isRTL
                  ? 'نیا صارف اکاؤنٹ شامل کریں (Add New User Account)'
                  : 'Add New User Account (نیا صارف اکاؤنٹ شامل کریں)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddUserSubmit} noValidate className="p-5 overflow-y-auto space-y-3.5">
              {formError && (
                <div className="rounded-md bg-[#FEE2E2] border border-[#FCA5A5] p-3 text-xs text-[#991B1B] font-semibold">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                  {isRTL ? 'مکمل نام' : 'Full Name'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Full Name' : 'مکمل نام'})
                  </span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ali Raza (مثلاً علی رضا)"
                  value={newUserForm.name}
                  onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'صارف نام' : 'Username'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Username' : 'صارف نام'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. admin_ali"
                    value={newUserForm.username}
                    onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                    className={`w-full mt-1 px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 outline-none ${
                      usernameStatus.checked
                        ? usernameStatus.available
                          ? 'border-[#15803D] focus:ring-[#15803D]'
                          : 'border-[#B91C1C] focus:ring-[#B91C1C]'
                        : 'border-[#CBD5E1] focus:ring-[#064E3B] focus:border-[#064E3B]'
                    }`}
                  />
                  {usernameStatus.checking && (
                    <p className="mt-1 text-[11px] text-[#64748B]">Checking availability... (دستیابی چیک کی جا رہی ہے...)</p>
                  )}
                  {!usernameStatus.checking && usernameStatus.checked && (
                    <p className={`mt-1 text-[11px] font-semibold ${usernameStatus.available ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {usernameStatus.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'کردار' : 'Role'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Role' : 'کردار'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                    className="w-full mt-1 px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                  >
                    <option value="ADMIN">Admin — Super Administrator (سپر ایڈمن)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'ای میل' : 'Email'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Email' : 'ای میل'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="email"
                    placeholder="admin@gmail.com"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className={`w-full mt-1 px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 outline-none ${
                      emailStatus.checked
                        ? emailStatus.available
                          ? 'border-[#15803D] focus:ring-[#15803D]'
                          : 'border-[#B91C1C] focus:ring-[#B91C1C]'
                        : 'border-[#CBD5E1] focus:ring-[#064E3B] focus:border-[#064E3B]'
                    }`}
                  />
                  {emailStatus.checking && (
                    <p className="mt-1 text-[11px] text-[#64748B]">Checking availability... (دستیابی چیک کی جا رہی ہے...)</p>
                  )}
                  {!emailStatus.checking && emailStatus.checked && (
                    <p className={`mt-1 text-[11px] font-semibold ${emailStatus.available ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {emailStatus.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'فون' : 'Phone'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Phone' : 'فون نمبر'})
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="+923001234567"
                    maxLength={13}
                    value={newUserForm.phone}
                    onChange={(e) => setNewUserForm({ ...newUserForm, phone: formatPakPhoneInput(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                  />
                  <p className="mt-1 text-[10px] text-[#64748B]">+92 followed by 10 digits (+92 کے بعد 10 ہندسے)</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'پاس ورڈ' : 'Password'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Password' : 'پاس ورڈ'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Lock className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-2.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      minLength={8}
                      placeholder="Enter password (پاس ورڈ)"
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                      className="w-full pl-8 pr-9 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-[#64748B] hover:text-[#064E3B] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-1.5 gap-y-0.5 text-[10px] font-semibold">
                    <span className={newUserForm.password.length >= 8 ? 'text-[#15803D]' : 'text-[#64748B]'}>8+ chars (8 حروف)</span>
                    <span className="text-[#CBD5E1]">•</span>
                    <span className={/[A-Z]/.test(newUserForm.password) ? 'text-[#15803D]' : 'text-[#64748B]'}>1 Capital A-Z (بڑا حرف)</span>
                    <span className="text-[#CBD5E1]">•</span>
                    <span className={/\d/.test(newUserForm.password) ? 'text-[#15803D]' : 'text-[#64748B]'}>1 Digit 0-9 (ہندسہ)</span>
                    <span className="text-[#CBD5E1]">•</span>
                    <span className={/[^A-Za-z0-9]/.test(newUserForm.password) ? 'text-[#15803D]' : 'text-[#64748B]'}>1 Special !@#$ (خاص علامت)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                    {isRTL ? 'پاس ورڈ کی تصدیق' : 'Confirm Password'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Confirm Password' : 'تصدیق'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Lock className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-2.5" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      minLength={8}
                      placeholder="Confirm password (تصدیق کریں)"
                      value={newUserForm.confirmPassword}
                      onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })}
                      className={`w-full pl-8 pr-9 py-2 text-xs bg-white border rounded-md focus:ring-2 outline-none ${
                        newUserForm.confirmPassword
                          ? newUserForm.confirmPassword === newUserForm.password
                            ? 'border-[#15803D] focus:ring-[#15803D]'
                            : 'border-[#B91C1C] focus:ring-[#B91C1C]'
                          : 'border-[#CBD5E1] focus:ring-[#064E3B] focus:border-[#064E3B]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-2 text-[#64748B] hover:text-[#064E3B] cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  {newUserForm.confirmPassword && (
                    <p
                      className={`mt-1 text-[10px] font-semibold ${
                        newUserForm.confirmPassword === newUserForm.password ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {newUserForm.confirmPassword === newUserForm.password
                        ? 'Passwords match. (پاس ورڈ مماثل ہیں)'
                        : 'Passwords do not match. (پاس ورڈ مماثل نہیں ہیں)'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">
                  {isRTL ? 'علاقہ / ڈویژن' : 'Territory / Division'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Territory / Division' : 'علاقہ / ڈویژن'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  value={newUserForm.division}
                  onChange={(e) => setNewUserForm({ ...newUserForm, division: e.target.value })}
                  className="w-full mt-1 px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                >
                  <option value="All Punjab (Apex HQ)">All Punjab — Apex HQ (پورا پنجاب — ہیڈ کوارٹر)</option>
                  {PUNJAB_DIVISIONS.map((div) => (
                    <option key={div} value={div}>{div} Division</option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#334155] bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-md cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#047857] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? (isRTL ? 'محفوظ ہو رہا ہے... (Creating...)' : 'Creating... (محفوظ ہو رہا ہے...)')
                    : (isRTL ? 'اکاؤنٹ بنائیں (Create Account)' : 'Create Account (اکاؤنٹ بنائیں)')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUserDetail && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden shadow-xl border border-[#CBD5E1]">
            <div className="flex justify-between items-center px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857]">
              <div className="flex items-center gap-3">
                <img src={selectedUserDetail.avatar} alt={selectedUserDetail.name} className="h-9 w-9 rounded-md object-cover border border-white/25" />
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedUserDetail.name}</h3>
                  <span className="text-[11px] text-emerald-100">@{selectedUserDetail.username}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B] font-medium">Assigned Role</span>
                <span className="font-semibold text-[#0F172A]">{formatRoleLabel(selectedUserDetail.role)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B] font-medium">Email Address</span>
                <span className="font-semibold text-[#0F172A]">{selectedUserDetail.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B] font-medium">Phone Number</span>
                <span className="font-semibold text-[#0F172A]">{selectedUserDetail.phone || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B] font-medium">Territory / Division</span>
                <span className="font-semibold text-[#0F172A]">{selectedUserDetail.division}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B] font-medium">Account Status</span>
                <span className="font-semibold text-[#15803D]">{selectedUserDetail.status}</span>
              </div>

              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedUserDetail(null)}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#047857] rounded-md cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-[110] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden shadow-xl border border-[#CBD5E1]">
            <div className="flex justify-between items-center px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857]">
              <h3 className="text-sm font-bold text-white">Delete User Account (صارف اکاؤنٹ حذف کریں)</h3>
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#334155] leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <strong className="text-[#0F172A]">{confirmDeleteUser.name}</strong>{' '}
                (<span className="font-mono text-[#064E3B]">@{confirmDeleteUser.username}</span>)? This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteUser(null)}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Cancel (منسوخ کریں)
                </button>
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={handleConfirmDeleteUser}
                  className="px-4 py-1.5 rounded-md bg-[#B91C1C] hover:bg-red-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {deletingUser ? 'Deleting...' : 'Delete Account (حذف کریں)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
