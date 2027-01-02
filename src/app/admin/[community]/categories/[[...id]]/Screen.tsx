'use client'

import { useParams } from 'next/navigation'
import { useAdminSession } from '@/components/admin/AdminAuthGate'
import CategoriesScreen, { AddCategory, OneCategory } from '@/components/admin/CategoriesScreen'

// /{community}/admin/categories (the list), /categories/add, and
// /categories/cat:<id>, one category. useParams doesn't decode a catch-all.
export default function Screen() {
  const token = useAdminSession().access_token
  const id = decodeURIComponent(useParams<{ id?: string[] }>().id?.[0] ?? '')
  if (id === 'add') return <AddCategory token={token} />
  if (id) return <OneCategory key={id} token={token} id={id.replace(/^cat:/, '')} />
  return <CategoriesScreen token={token} />
}
