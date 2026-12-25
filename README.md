# 巷口轉轉

![巷口轉轉](cover.jpg)

不知道吃什麼就轉一下。在地人和網友推薦的台灣美食地圖 App，打開會用 GPS 找附近被點名的店，或讓紅色圓桌幫你選一家。目前涵蓋台北、新北、桃園、台中、台南、高雄。

**直接打開：<https://ykhlll-oss.github.io/meishi-guide/>**

（舊名「美食指南」，網址不變。）

## 裝到手機

這是一個可以安裝的網頁 App，不用經過 App Store 或 Google Play。

- **iPhone / iPad**：用 Safari 打開上面的網址，按下方的分享鍵，選「加入主畫面」，再按「新增」。
- **Android**：用 Chrome 打開上面的網址，在右上角選單選「安裝應用程式」或「加到主畫面」。
- **電腦**：用 Chrome 或 Edge 打開，按網址列右邊的安裝圖示。

裝好之後，從桌面圖示打開就是全螢幕。沒有網路時仍可以看店家清單和評論（地圖底圖需要網路）。每次打開都會自動拿最新的資料。之前裝過「美食指南」的，把舊圖示刪掉重新加一次，名字和圖示才會換新。

## 功能

- **今天吃什麼**：圓桌一次端上 12 盤附近的店，按「轉」或用手撥，停在燈下的那一盤就是答案，直接看到照片、距離、營業時間和網友怎麼說。可以選早餐、早午餐、午餐、下午茶、晚餐或宵夜，設定每人預算，把不想吃的種類點掉。
- **附近的店**：打開就定位，依距離列出附近被網友點名的店，也可以選地標或拖曳地圖上的藍點。
- **Google 地圖的店家卡**：點開店家或轉到一家時，直接顯示 Google 地圖的實拍照片、星等、評論總數、價位和評論總結。我們沒有營業時間的店，卡片上會一併顯示 Google 的營業時間和評論，其他店在店家頁可以再展開評論。這些內容當下向 Google 讀取，不儲存在這裡；讀不到時照樣可以用，只顯示示意圖。
- **網友星等**：每家店顯示高分與低分評論各幾則、大家最常提到什麼，附留言摘錄與出處。評論滿 5 則才給星等；低分比高分多的店預設收起來。
- 深色與淺色模式、手機與電腦版面。

## 資料怎麼來的

- 店家與評論整理自新聞報導轉述的網友討論（PTT、Dcard、Threads、Facebook 等），以及網友和小型美食帳號自己寫的分享文。引言是摘錄，可能和原文略有出入。不收業配、網美打卡文，也不收媒體自己挑的名單。
- 星等只用這裡收集到的網友留言計算（高分算 5 分、低分算 1 分，加上 2 票 3 分取平均），不是 Google 的評分。
- 沒有評論的店是網友推薦的口袋名單，只列店名與位置。
- 留言提到連鎖店時，多半沒說是哪一家分店，所以顯示離你最近的那一家。
- 每人價位是依餐點種類和公開報導估的大概範圍，不是店家公告的價格，也不是 Google 的資料。
- 清單和圓桌上的餐點照片是**同類餐點的示意圖**，不是那家店的實拍。店家實拍只來自 Google 地圖的店家卡。
- 營業時間來自 OpenStreetMap、臺南市與桃園市觀光旅遊局的開放資料、近年報導和少數網友文章，目前只有一部分店家有，而且可能已經變動，出發前請再確認。圓桌先放確定有開的店，不到 12 家時才用沒有營業時間的店補滿，並標上「?」。
- 店家可能已經搬遷或歇業，資料僅供參考。

## 來源與元件

- 餐點照片：Flickr 攝影者的作品，經 [Open Images](https://storage.googleapis.com/openimages/web/index.html) 和 [YFCC100M](https://multimediacommons.wordpress.com/yfcc100m-core-dataset/) 取得，授權為 [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) 或 [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)，已裁切、縮小，裁切後的檔案沿用原本的授權。每張的攝影者、原始頁面與授權列在 [`photos.json`](photos.json) 和 App 的「關於」頁。
- 店家卡：[Google Maps Platform Places UI Kit](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview)，內容屬於 Google 與其提供者。
- 店名字體：改自 [Chiron GoRound TC（昭源環方）](https://github.com/chiron-fonts)，只保留用到的字，依 [SIL Open Font License 1.1](f/OFL.txt) 授權。
- 部分店家的營業時間與位置：臺南市政府觀光旅遊局 2026「臺南旅遊網店家資料」、桃園市政府觀光旅遊局 2026「桃園市消費資料（中）」，依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)使用。
- 部分店家與分店的地址：財政部財政資訊中心 2026「[全國營業(稅籍)登記資料集](https://data.gov.tw/dataset/9400)」，依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)使用。
- 地圖與營業時間資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 貢獻者（ODbL）、[Overture Maps](https://overturemaps.org/)。
- 地圖元件：[MapLibre GL JS](https://maplibre.org/)、[PMTiles](https://protomaps.com/)。
