import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { getStoreProductByCode } from '@/lib/store.functions'

export const Route=createFileRoute('/_authenticated/store/$code')({
  head:()=>({meta:[{title:'المنتج — صيدلية المصلي'},{name:'robots',content:'noindex'}]}),
  component:LegacyStoreProduct,
})
function LegacyStoreProduct(){
  const {code}=Route.useParams()
  const fetchOne=useServerFn(getStoreProductByCode)
  // New identity-only key; never hydrate old legacy stock-bearing cache.
  const {data:item,isLoading,error}=useQuery({
    queryKey:['legacy-store-public-identity-v1',code],
    queryFn:()=>fetchOne({data:{code}}),
    staleTime:0,gcTime:0,retry:false,
  })
  return <main dir="rtl" className="max-w-3xl mx-auto p-4 pt-24 space-y-4">
    <h1 className="text-2xl font-bold">استفسار عن الصنف</h1>
    {isLoading?<p role="status">جارٍ التحقق من الصنف…</p>:error||!item?.id?
      <p role="status">تعذّر تحديد الصنف بشكل مؤكد. ابحث في المتجر أو تواصل مع الصيدلية.</p>:
      <section className="border rounded-xl p-4 space-y-2">
        <p className="font-semibold">{item.name}</p>
        <p>السعر والتوفر بحاجة إلى تأكيد من الصيدلية.</p>
        <Link className="text-primary underline" to="/product/$productId" params={{productId:item.id}}>عرض صفحة الصنف والاستفسار</Link>
      </section>}
    <Link className="text-primary underline" to="/shop">العودة إلى المتجر</Link>
  </main>
}
