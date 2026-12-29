import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {beforeEach,describe,it,expect,vi} from 'vitest'
const fixture=vi.hoisted(()=>({query:{q:'synthetic',page:1},state:{} as Record<string,unknown>}))
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=> (options:Record<string,unknown>)=>({...options,useSearch:()=>fixture.query}),Link:({children}:{children:React.ReactNode})=><a>{children}</a>,useNavigate:()=>vi.fn()}))
vi.mock('@tanstack/react-query',()=>({useQuery:()=>({...fixture.state,refetch:vi.fn()})}))
vi.mock('@/shared/branding',()=>({PHARMACY:{whatsappUrl:'https://example.invalid'}}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductGuideLink',()=>({ProductGuideLink:()=>null}))
vi.mock('@/lib/catalog.functions',()=>({listProducts:()=>{throw new Error('test must not call network')}}))
vi.mock('@/lib/public-query-cache',()=>({PRODUCT_IMAGE_REFRESH_MS:30000}))
import {Route} from '@/routes/search'
const page=()=>{const C=(Route as unknown as {component:React.ComponentType}).component;const d=document.createElement('div');d.innerHTML=renderToStaticMarkup(<C/>);return d}
beforeEach(()=>{fixture.query={q:'synthetic',page:1};fixture.state={data:undefined,isFetching:false,isPending:true,isError:false,fetchStatus:'paused'}})
describe('search results status',()=>{
it('paused initial query does not misreport a definitive empty result',()=>{const d=page();expect(d.textContent).not.toContain('لم نجد اسمًا');expect(d.querySelector('[role=status]')?.textContent??'').toContain('اتصال')})
it('pending idle initial query is not a definitive empty result',()=>{fixture.state.fetchStatus='idle';const d=page();expect(d.textContent).not.toContain('لم نجد اسمًا');expect(d.querySelector('[role=status]')?.textContent??'').toContain('جاري البحث')})
it('fetching initial query announces loading',()=>{fixture.state.fetchStatus='fetching';fixture.state.isFetching=true;expect(page().querySelector('[role=status]')?.textContent??'').toContain('جاري البحث')})
it('confirmed empty successful data retains no matches',()=>{fixture.state={data:{items:[],total:0},isPending:false,isFetching:false,isError:false,fetchStatus:'idle'};expect(page().textContent).toContain('لم نجد اسمًا')})
it('error keeps retry message and short query keeps prompt',()=>{fixture.state={isPending:false,isError:true,isFetching:false,fetchStatus:'idle'};expect(page().textContent).toContain('تعذّر البحث');fixture.query.q='x';expect(page().textContent).toContain('اكتب حرفين')})
})
