import { Pencil, Plus, Power, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, Modal } from '../components/ui'
import { useApp } from '../context/useApp'
import { userService } from '../services/userService'
import { formatDate, roleLabels } from '../utils/formatters'

const roleFilters = [
  ['ALL', 'Tous les comptes'],
  ['FOURNISSEUR', 'Fournisseurs'],
  ['AUTORITE_CONTRACTANTE', 'Autorité Contractante'],
  ['COMMISSION_EVALUATION', "Commission d’évaluation"],
  ['AUDITEUR', 'Auditeur'],
  ['ADMIN', 'Administrateur'],
]

const roleOrder = ['ADMIN', 'AUTORITE_CONTRACTANTE', 'COMMISSION_EVALUATION', 'AUDITEUR', 'FOURNISSEUR']

const initials = (name = '') => name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [editing, setEditing] = useState(null)
  const [editRole, setEditRole] = useState('FOURNISSEUR')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { showToast } = useApp()

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setUsers(await userService.list())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const base = users.filter((user) => roleFilter === 'ALL' || user.role === roleFilter)
    if (roleFilter !== 'ALL') return base
    return [...base].sort((a, b) => {
      const order = roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role)
      return order !== 0 ? order : (a.nom || '').localeCompare(b.nom || '')
    })
  }, [roleFilter, users])

  const openEdit = (user) => {
    setEditing(user)
    setEditRole(user.role)
  }

  const updateRole = async () => {
    setSaving(true)
    try {
      const updated = await userService.updateRole(editing.id, editRole)
      setUsers((current) => current.map((item) => item.id === editing.id ? updated : item))
      setEditing(null)
      showToast('Rôle mis à jour')
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const deactivate = async (user) => {
    if (!window.confirm(`Désactiver le compte de ${user.nom} ?`)) return
    try {
      await userService.deactivate(user.id)
      setUsers((current) => current.filter((item) => item.id !== user.id))
      showToast('Utilisateur désactivé')
    } catch (requestError) {
      showToast(requestError.message, 'error')
    }
  }

  return <div className="admin-users-page">
    <header className="directory-head">
      <div>
        <span className="directory-head__eyebrow">ANNUAIRE · {users.length} COMPTE{users.length === 1 ? '' : 'S'} ENREGISTRÉ{users.length === 1 ? '' : 'S'}</span>
        <h1>Utilisateurs</h1>
        <p>Qui a accès à la plateforme, avec quel rôle et quelles permissions.</p>
      </div>
      <Link className="btn btn--primary" to="/app/utilisateurs/nouveau"><Plus size={16} /> Nouvel utilisateur</Link>
    </header>

    <nav className="directory-tabs" aria-label="Filtrer les utilisateurs par rôle">
      {roleFilters.map(([value, label]) => <button className={roleFilter === value ? 'active' : ''} data-accent={value} onClick={() => setRoleFilter(value)} type="button" key={value}>
        <i className="directory-tabs__dot" />
        {label}
        <b>{value === 'ALL' ? users.length : users.filter((user) => user.role === value).length}</b>
      </button>)}
    </nav>

    {loading
      ? <div className="loading-state"><span className="spinner" /> Chargement des utilisateurs…</div>
      : error
        ? <EmptyState icon={UsersRound} title="Utilisateurs indisponibles" description={error} />
        : filtered.length === 0
          ? <EmptyState icon={UsersRound} title="Aucun utilisateur" description="Aucun compte ne correspond au rôle sélectionné." />
          : <div className="directory-list" role="list">
            {filtered.map((user) => <article className="directory-row" data-accent={user.role} key={user.id} role="listitem">
              <span className="directory-row__avatar">{initials(user.nom)}</span>
              <div className="directory-row__identity">
                <b>{user.nom}</b>
                <small>{user.email}</small>
              </div>
              <span className="directory-row__role">{roleLabels[user.role] || user.role}</span>
              <time className="directory-row__date" dateTime={user.createdAt}>Depuis le {formatDate(user.createdAt)}</time>
              <div className="directory-row__actions">
                <button onClick={() => openEdit(user)} title="Modifier le rôle" type="button"><Pencil size={14} /></button>
                <button className="directory-row__danger" onClick={() => deactivate(user)} title="Désactiver le compte" type="button"><Power size={14} /></button>
              </div>
            </article>)}
          </div>}

    <footer className="directory-footer"><span>{filtered.length} compte{filtered.length === 1 ? '' : 's'}</span> affiché{filtered.length === 1 ? '' : 's'} sur {users.length} au total</footer>

    <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Modifier le rôle" footer={<><button className="btn btn--ghost" onClick={() => setEditing(null)} type="button">Annuler</button><button className="btn btn--primary" disabled={saving} onClick={updateRole} type="button">{saving ? <span className="spinner" /> : 'Enregistrer'}</button></>}>
      {editing && <div className="form"><p><b>{editing.nom}</b><br /><small>{editing.email}</small></p><label>Rôle<select value={editRole} onChange={(event) => setEditRole(event.target.value)}>{roleFilters.filter(([value]) => value !== 'ALL').map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>}
    </Modal>
  </div>
}
