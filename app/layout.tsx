import './globals.css';
import type { Metadata, Viewport } from 'next';
export const metadata: Metadata = { title: 'オンライン捜査システム', description: 'ARG捜査チームのための勤怠・資料管理システム' };
export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#000000' }, { media: '(prefers-color-scheme: light)', color: '#ffffff' }] };
// 使用アイコンのみサブセット読み込み（軽量化）。新しいアイコンを使うときは icon_names に追加（アルファベット順）
const ICONS = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,500,0..1,0&icon_names=add,admin_panel_settings,arrow_back,arrow_forward,article,attach_file,autorenew,badge,beach_access,block,brush,campaign,cancel,check,chevron_right,close,code,coffee,content_copy,dashboard,delete,delete_sweep,description,desktop_access_disabled,download,draft,draw,edit,emergency_home,event_available,fact_check,folder_open,folder_shared,forum,gavel,graphic_eq,group,groups,help,image,inbox,info,ink_eraser,key,link,list_alt,lock,login,logout,menu_book,movie,open_in_new,person_add,picture_as_pdf,play_arrow,public,replay,reply,right_panel_close,right_panel_open,rocket_launch,save,schedule,screen_share,screenshot_monitor,send,settings,shield_person,smart_toy,stop,stop_screen_share,stylus,table_view,task_alt,timeline,travel_explore,tv,undo,upload_file,view_in_ar,visibility,visibility_off&display=block';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400..900&family=Noto+Sans+JP:wght@400;500;700;900&family=Roboto+Mono:wght@500&display=swap" />
        <link rel="stylesheet" href={ICONS} />
      </head>
      <body>{children}</body>
    </html>
  );
}
