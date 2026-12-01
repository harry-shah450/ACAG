import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { usersApi } from '../../api/endpoints';
import {
  UserCog,
  Users,
  ShieldCheck,
  Plus,
  Search,
  X,
  Eye,
  Lock,
  Mail,
  Phone,
  LayoutGrid,
  List,
  MapPin,
  Shield,
  RefreshCw
} from 'lucide-react';

const formatUser = (u) => {
  const name = u.username === 'admin'
    ? 'Muhammad Harram Admin'
    : (u.name || (u.first_name || u.last_name ? `${u.first_name || ''} ${u.last_name || ''}`.trim() : u.username));
  const initials = encodeURIComponent(name);
  const role = u.role === 'ADMIN' ? 'ADMIN' : 'SUB_ADMIN';
  return {
    id: u.id,
    name,
    username: u.username,
    role,
    email: u.email || 'admin@acag.punjab.gov.pk',
    phone: u.phone || '+92 42 99001234',
    division: u.division || 'All Punjab (Apex HQ)',
    district: u.district || 'Lahore',
    status: u.is_active !== false ? 'Active' : 'Inactive',
    joinedDate: u.created_at ? u.created_at.split('T')[0] : '2026-10-04',
    avatar: `https://ui-avatars.com/api/?name=${initials}&background=4f46e5&color=fff&bold=true&rounded=true`,
  };
};

export const UserManagement = () => {
  const { isRTL } = useLanguage();
  const { showToast } = useDashboardData();
  const [usersList, setUsersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeRoleFilter, setActiveRoleFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('GRID');
  const [formError, setFormError] = useState('');

  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);

  const [newUserForm, setNewUserForm] = useState({
    name: '',
    username: '',
    role: 'SUB_ADMIN',
    email: '',
    phone: '',
    division: 'Lahore',
    password: '',
  });

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await usersApi.getUsers();
      const list = res?.data?.results || res?.results || (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));
      if (Array.isArray(list) && list.length > 0) {
        setUsersList(list.map(formatUser));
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

  const totalUsers = usersList.length;
  const activeUsers = usersList.filter((u) => u.status === 'Active').length;
  const adminsCount = usersList.filter((u) => u.role === 'ADMIN').length;
  const subAdminsCount = usersList.filter((u) => u.role === 'SUB_ADMIN').length;

  const filteredUsers = usersList.filter((u) => {
    if (activeRoleFilter !== 'ALL' && u.role !== activeRoleFilter) return false;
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
    try {
      const payload = {
        username: newUserForm.username.trim(),
        role: newUserForm.role,
        email: newUserForm.email.trim(),
        phone: newUserForm.phone.trim(),
        division: newUserForm.division,
        password: newUserForm.password || 'Vigilant@123',
      };
      await usersApi.registerUser(payload);
      showToast(`Account created for @${payload.username} (${payload.role === 'ADMIN' ? 'Admin' : 'Sub-Admin'})`);
      await fetchUsers();
      setIsAddUserModalOpen(false);
      setNewUserForm({
        name: '',
        username: '',
        role: 'SUB_ADMIN',
        email: '',
        phone: '',
        division: 'Lahore',
        password: '',
      });
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      setFormError(firstErr || err?.response?.data?.message || 'Failed to create user account.');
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

  const getRoleBadge = (role) => {
    return role === 'ADMIN'
      ? 'bg-purple-50 text-purple-800 border-purple-200'
      : 'bg-emerald-50 text-emerald-800 border-emerald-200';
  };

  const formatRoleLabel = (role) => (role === 'ADMIN' ? 'Admin' : 'Sub-Admin');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              User & Access Control
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-orange-100 text-orange-800">
              Admin & Sub-Admin RBAC
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Create and manage Admin and Sub-Admin accounts. Sub-Admin page visibility is controlled in Settings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchUsers}
            title="Refresh Live Users"
            className="p-2.5 rounded-2xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setIsAddUserModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold shadow-xs flex items-center gap-2 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add New User Account</span>
          </button>
        </div>
      </div>

      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-700 border border-purple-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Accounts</span>
            <span className="text-2xl font-black text-slate-900 block font-mono">{totalUsers} Users</span>
            <span className="text-[10px] text-emerald-600 font-bold">{activeUsers} Active Accounts</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Admins</span>
            <span className="text-2xl font-black text-indigo-900 block font-mono">{adminsCount}</span>
            <span className="text-[10px] text-slate-400 font-medium">Full System Access</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <UserCog className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Sub-Admins</span>
            <span className="text-2xl font-black text-emerald-800 block font-mono">{subAdminsCount}</span>
            <span className="text-[10px] text-emerald-700 font-bold">Page-Restricted Access</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Access Policy</span>
            <span className="text-2xl font-black text-blue-900 block font-mono">2 Roles</span>
            <span className="text-[10px] text-blue-700 font-bold">Admin & Sub-Admin Only</span>
          </div>
        </div>
      </div>

      {/* Role Filter Tabs & Search Bar */}
      <div className="bg-white p-3.5 rounded-3xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3.5' : 'left-3.5'} top-2.5`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, username, email, phone..."
            className={`w-full ${isRTL ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} py-2 text-xs bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800 font-medium transition`}
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'All Roles', count: usersList.length },
              { id: 'ADMIN', label: 'Admin', count: adminsCount },
              { id: 'SUB_ADMIN', label: 'Sub-Admin', count: subAdminsCount },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRoleFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeRoleFilter === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                    activeRoleFilter === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

          <div className="flex items-center bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded-xl transition cursor-pointer ${
                viewMode === 'GRID' ? 'bg-white text-orange-700 shadow-xs font-bold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded-xl transition cursor-pointer ${
                viewMode === 'TABLE' ? 'bg-white text-orange-700 shadow-xs font-bold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main List: Grid or Table View */}
      {viewMode === 'GRID' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredUsers.map((u) => (
            <div
              key={u.id}
              className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md transition-all space-y-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={u.avatar}
                      alt={u.name}
                      className="h-12 w-12 rounded-2xl object-cover border border-slate-100 shadow-xs"
                    />
                    <div>
                      <h3 className="text-sm font-black text-slate-900 leading-tight">{u.name}</h3>
                      <span className="text-xs text-slate-400 font-medium">@{u.username}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-black border uppercase tracking-wider ${getRoleBadge(
                      u.role
                    )}`}
                  >
                    {formatRoleLabel(u.role)}
                  </span>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{u.division}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{u.email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{u.phone || 'No phone provided'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${u.status === 'Active' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  <span className={`h-2 w-2 rounded-full ${u.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  {u.status}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUserDetail(u)}
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                    title="View Profile Details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                      u.status === 'Active'
                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full border-collapse text-xs min-w-[700px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>User</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Role</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Contact</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Division / Territory</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Status</th>
                  <th className="py-3.5 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img src={u.avatar} alt={u.name} className="h-8 w-8 rounded-xl object-cover" />
                        <div>
                          <span className="font-black text-slate-900 block">{u.name}</span>
                          <span className="text-[11px] text-slate-400">@{u.username}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase tracking-wider ${getRoleBadge(
                          u.role
                        )}`}
                      >
                        {formatRoleLabel(u.role)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{u.email}</div>
                      <div className="text-[11px] text-slate-400">{u.phone}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">{u.division}</td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        u.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${u.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedUserDetail(u)}
                        className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 mr-2 transition cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-4 sm:p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center justify-between gap-2 flex-1 pr-3">
                <span>Add New User Account</span>
                <span className="text-sm font-bold text-slate-500">(نیا صارف اکاؤنٹ شامل کریں)</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-bold">
                {formError}
              </div>
            )}

            <form onSubmit={handleAddUserSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Username</span><span className="font-semibold text-slate-500 normal-case">(صارف نام)</span></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. subadmin_ali"
                    value={newUserForm.username}
                    onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Role</span><span className="font-semibold text-slate-500 normal-case">(کردار)</span></label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  >
                    <option value="ADMIN">Admin — Super Administrator (ایڈمن)</option>
                    <option value="SUB_ADMIN">Sub-Admin (سب ایڈمن)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Email</span><span className="font-semibold text-slate-500 normal-case">(ای میل)</span></label>
                  <input
                    type="email"
                    required
                    placeholder="subadmin@gmail.com"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Phone</span><span className="font-semibold text-slate-500 normal-case">(فون)</span></label>
                  <input
                    type="text"
                    placeholder="+92 300 1234567"
                    value={newUserForm.phone}
                    onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Password</span><span className="font-semibold text-slate-500 normal-case">(پاس ورڈ)</span></label>
                  <div className="relative mt-1">
                    <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="Min 8 characters"
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-600 uppercase"><span>Territory / Division</span><span className="font-semibold text-slate-500 normal-case">(علاقہ / ڈویژن)</span></label>
                  <select
                    value={newUserForm.division}
                    onChange={(e) => setNewUserForm({ ...newUserForm, division: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  >
                    <option value="All Punjab (Apex HQ)">All Punjab — Apex HQ (پورا پنجاب)</option>
                    <option value="Lahore">Lahore Division (لاہور ڈویژن)</option>
                    <option value="Rawalpindi">Rawalpindi Division (راولپنڈی ڈویژن)</option>
                    <option value="Faisalabad">Faisalabad Division (فیصل آباد ڈویژن)</option>
                    <option value="Multan">Multan Division (ملتان ڈویژن)</option>
                    <option value="Gujranwala">Gujranwala Division (گوجرانوالہ ڈویژن)</option>
                    <option value="Bahawalpur">Bahawalpur Division (بہاولپور ڈویژن)</option>
                    <option value="Sargodha">Sargodha Division (سرگودھا ڈویژن)</option>
                    <option value="Sahiwal">Sahiwal Division (ساہیوال ڈویژن)</option>
                    <option value="DG Khan">DG Khan Division (ڈی جی خان ڈویژن)</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel (منسوخ کریں)
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-xl shadow-xs cursor-pointer"
                >
                  Create Account (اکاؤنٹ بنائیں)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUserDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <img src={selectedUserDetail.avatar} alt={selectedUserDetail.name} className="h-12 w-12 rounded-2xl object-cover" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">{selectedUserDetail.name} <span className="font-semibold text-slate-500">(صارف کی تفصیل)</span></h3>
                  <span className="text-xs text-slate-400 font-bold">@{selectedUserDetail.username}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Assigned Role (تفویض کردہ کردار)</span>
                <span className="font-bold text-slate-900">{formatRoleLabel(selectedUserDetail.role)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Email Address (ای میل پتہ)</span>
                <span className="font-bold text-slate-900">{selectedUserDetail.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Phone Number (فون نمبر)</span>
                <span className="font-bold text-slate-900">{selectedUserDetail.phone}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Territory / Division (علاقہ / ڈویژن)</span>
                <span className="font-bold text-slate-900">{selectedUserDetail.division}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Account Status (اکاؤنٹ کی حیثیت)</span>
                <span className="font-bold text-emerald-600">{selectedUserDetail.status}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Close (بند کریں)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
