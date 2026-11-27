export type Theme='dark'|'light'
export const THEME_KEY='torakku-theme'
export const THEME_EVENT='torakku-theme-change'
export function applyTheme(theme:Theme){
 document.documentElement.dataset.theme=theme
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='light'?'#f4f6f9':'#090909')
}
export function initializeTheme(){
 let theme:Theme='dark'
 try{if(localStorage.getItem(THEME_KEY)==='light')theme='light'}catch{/* El modo funciona también sin almacenamiento. */}
 applyTheme(theme)
}
