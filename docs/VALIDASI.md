# Validasi, batasan, dan rujukan

**Status: skrining awal, BELUM divalidasi untuk klaim pengukuran.** Aplikasi tidak boleh memakai klaim "mengukur secara akurat",
"mencegah cedera", atau "mendiagnosis" sebelum validasi di bawah dilakukan.

## Yang sudah diuji (teknis, bukan klinis)
| Hal | Cara | Hasil |
|---|---|---|
| Perhitungan sudut & status | 15 uji unit dengan pose sintetis bersudut diketahui (`tests/analysis.test.mjs`) | lolos |
| Gerbang kualitas, agregasi median, filter getaran | uji unit | lolos |
| Model pose berjalan di peramban dari berkas lokal, di bawah CSP ketat | Chrome headless: unggah foto orang + kamera palsu | titik tubuh terdeteksi pada foto; kamera palsu tanpa orang dilaporkan "belum terdeteksi" |
| Backend: auth, kontrol akses antar-pengguna, validasi, PDF, hapus akun | 12 uji pytest + uji integrasi UI | lolos |

## Fitur kalibrasi, asimetri, dan sesi (belum divalidasi pada data nyata)
- **Sensor orientasi:** logika Euler→kemiringan diuji unit dan dengan peristiwa `deviceorientation` sintetis di Chrome headless. **Tidak diuji pada ponsel nyata**; tanda sumbu bisa berbeda antar perangkat/peramban, sehingga sensor hanya dipakai sebagai gerbang dan panduan (membatasi hasil ke "perkiraan" bila menyimpang jauh) dan **tidak memutar titik tubuh otomatis**.
- **Penanda horizontal / koreksi putaran:** matematika diuji dengan data sintetis dan klik di peramban; keakuratan pada foto nyata belum diukur. Ambang awal (4°/8° tegak, 3°/6° putaran, penanda maks. 25°) adalah nilai awal tanpa sumber terverifikasi.
- **Asimetri:** rentang awal (selisih lengan mengembang 0–10°, jarak siku 0–12%, posisi tangan 0–15%, pergeseran kepala 0–10%, selisih antar-sisi samping 10°) tanpa sumber terverifikasi. Perbandingan antar-foto samping mencampur asimetri tubuh dengan perubahan postur antar foto.
- **Pengenalan tampak otomatis** adalah heuristik berbasis proporsi titik tubuh; belum divalidasi, tampak depan/serong tidak didukung (dilaporkan "belum dikenali"). Pengguna dapat menimpa per foto.
- Hasil terhadap dua foto atas contoh: keduanya dikenali "atas" (keyakinan rendah/sedang); satu foto hanya terdeteksi setelah diputar internal sehingga nilainya "perkiraan".

## Beranda 3D dan tema
- Model 3D adalah ilustrasi; geometri sudutnya diuji unit (sudut yang dihitung dari titik sama dengan parameter). Panjang ruas, tinggi meja/monitor dan bentuk tubuh adalah nilai ilustratif, bukan antropometri terverifikasi.
- Diuji di Chrome headless (desktop dan 390 px, mode gelap) dan pembaruan service worker di localhost. Kinerja pada ponsel kelas bawah dan kontras warna pada semua layar belum diuji; kombinasi teks utama dihitung ≥ 4,5:1 (putih di #1565ff 4,84:1).

## Yang BELUM diuji
- **Akurasi sudut duduk tampak samping pada foto/video nyata.** Satu-satunya foto orang yang dipakai uji adalah foto setengah badan tampak depan; ia membuktikan model berjalan, bukan akurasi analisis duduk.
- Perangkat nyata (ponsel Android/iOS), kamera nyata, performa FPS, dan baterai.
- Build APK/AAB/IPA (lihat `MOBILE.md`), Dockerfile, dan docker-compose.
- Ambang ergonomi oleh ahli (`reviewStatus: "belum ditinjau ahli"`).

## Tampak atas (superior): status bukti
- Tiga pencarian PubMed (kamera di atas/overhead/top-view + estimasi pose + postur/ergonomi, 2019 dan sesudahnya) **tidak menemukan satu pun artikel**. Tidak ada bukti yang saya verifikasi bahwa MediaPipe BlazePose akurat untuk putaran bahu atau kepala dari kamera atas. Pencarian PubMed tidak mencakup seluruh literatur teknik/ilmu komputer, jadi ketiadaan hasil bukan bukti bahwa studi seperti itu tidak ada.
- Rentang awal tampak atas (putaran bahu 0–15°, putaran kepala 0–20°, lengan mengembang 0–30°) adalah **nilai awal tanpa sumber terverifikasi** dan ditandai demikian di aplikasi. OSHA hanya menyebut postur netral dan siku dekat badan.
- Kecocokan "foto ini memang dari atas" hanya dinilai dengan heuristik rasio panjang badan terhadap lebar bahu (`topView` di `thresholds.js`), yang belum divalidasi; aplikasi tidak dapat memastikan kamera tegak lurus ke bawah. Pada uji dengan foto tampak depan, heuristik menandai "belum tampak memendek seperti dari atas", tetapi foto depan dengan badan pendek bisa lolos.
- Makna "putaran bahu" mensyaratkan kamera sejajar meja/monitor; bila tidak, nilai berubah.
- Uji yang dilakukan hanya pose sintetis (sudut diketahui), simulasi, dan satu foto tampak depan untuk menguji alur. **Belum ada uji akurasi tampak atas pada orang nyata.**

- Pada dua foto contoh tampak atas dari pengguna (orang dari belakang, monitor di bagian atas gambar), model mendeteksi satu foto pada orientasi asli dan satu foto hanya setelah diputar 180° (bahu terpotong tepi bawah). Pada foto pertama, titik bahu terletak di dalam area kepala (tertutup) sehingga arah lengan atas dan nilai "lengan mengembang" tidak dapat dipercaya; hasil pada foto yang diputar dibatasi sebagai "perkiraan". Ini dua pengamatan kualitatif, bukan uji akurasi.

## Peta keterlihatan bagian tubuh
Status dan alasan diturunkan dari keyakinan (`visibility`) titik tubuh dari model dan letaknya terhadap bingkai. Aplikasi **tidak dapat membedakan** penyebab "tertutup" (meja, pakaian, bagian tubuh lain) dari pencahayaan buruk atau kegagalan model, sehingga alasannya ditulis sebagai kemungkinan. Keyakinan model bukan probabilitas terkalibrasi.

## Keterbatasan metode (ditampilkan juga kepada pengguna)
1. Sudut dihitung dari titik 2D. Kamera yang tidak benar-benar dari samping mengubah nilai; karena itu tampak depan/serong ditolak atau diturunkan statusnya.
2. Jarak ke monitor tidak dapat diukur tanpa kalibrasi skala; aplikasi meminta input manual dan menandainya "dilaporkan pengguna".
3. Kontak punggung–sandaran tidak disimpulkan dari gambar (status "tidak dapat dipastikan" kecuali diisi pengguna).
4. Pergelangan tangan, leher (tanpa titik C7), dan telapak kaki hanya sampai status "perkiraan": titik acuannya kurang andal.
5. Pakaian longgar, rambut, kursi yang menutupi pinggul, dan bentuk tubuh dapat menggeser titik sendi.

## Rujukan terverifikasi (PubMed, diambil Des 2026)
Berdasarkan PubMed, dengan metadata yang dibaca langsung:
- Murugan AS dkk. *Optimising computer vision-based ergonomic assessments: sensitivity to camera position and monocular 3D pose model.* Ergonomics 2025;68(1):120-137. [doi:10.1080/00140139.2024.2304578](https://doi.org/10.1080/00140139.2024.2304578). Membandingkan BlazePose dan model 3D lain; posisi kamera **samping** memberi MAE terendah. Desain: studi perbandingan algoritma pada tugas RULA. Batas: model 3D, bukan duduk di meja kerja dengan 2D. *Dipakai untuk:* mengharuskan kamera dari samping.
- Asaeda M dkk. *Reliability and validity of knee valgus angle calculation at single-leg drop landing by posture estimation using machine learning.* Heliyon 2024;10(17):e36338. [doi:10.1016/j.heliyon.2024.e36338](https://doi.org/10.1016/j.heliyon.2024.e36338). 15 peserta; MediaPipe Pose vs VICON; selisih 18,83–19,68° pada nilai absolut, validitas konkuren tidak signifikan untuk nilai absolut. Batas: bidang frontal, pendaratan satu kaki, bukan duduk. *Dipakai untuk:* peringatan bahwa sudut absolut dari pose monokular dapat bias, sehingga aplikasi menekankan status/rentang, keyakinan, dan perbandingan antarsesi, bukan angka "benar".
- Roggio F dkk. *A comprehensive analysis of the machine learning pose estimation models used in human movement and posture analyses: A narrative review.* Heliyon 2024;10(21):e39977. [doi:10.1016/j.heliyon.2024.e39977](https://doi.org/10.1016/j.heliyon.2024.e39977). Ulasan naratif (bukan sistematis): potensi ergonomi, tetapi tantangan akurasi, kualitas data, dan perlunya protokol standar. *Dipakai untuk:* konteks umum.
- Chidambaram V dkk. *Ergonomic investigations on novel dynamic postural estimator using blaze pose and transfer learning.* Ergonomics 2024;67(2):240-256. [doi:10.1080/00140139.2023.2221411](https://doi.org/10.1080/00140139.2023.2221411). Akurasi klasifikasi kelas tindakan RULA 94,12% pada dataset mereka; satu orang per gambar. Batas: klasifikasi dataset sendiri, bukan validitas sudut sendi. *Dipakai untuk:* menunjukkan arah penelitian, bukan sebagai bukti akurasi aplikasi ini.

Rujukan lain yang hanya terbaca dari cuplikan hasil pencarian web dan **belum diverifikasi penuh**: tinjauan pelingkupan otomasi penilaian ergonomi (Iyer dkk., Ergonomics); tinjauan sistematis akurasi mocap tanpa marker untuk analisis risiko industri (Sensors 2025, 25(17):5513); Zhang dkk., validitas konkuren OpenCap/MediaPipe untuk mengangkat beban. Jangan dijadikan bukti utama sebelum dibaca lengkap.

**Kesenjangan bukti:** dalam pencarian ini tidak ditemukan studi yang memvalidasi sudut siku/lutut/pinggul duduk di meja kerja khusus untuk MediaPipe BlazePose 2D. Itu sebabnya validasi di bawah diperlukan sebelum klaim pengukuran apa pun.

## Rujukan rentang ergonomi
- OSHA, *Computer Workstations eTool — Good Working Positions*: siku 90–120°, sudut paha–badan > 90° (condong ke belakang 105–120°), kaki ditopang, punggung ditopang. <https://osha.gov/etools/computer-workstations/positions>. Halaman ini **tidak** memberi angka lutut, jarak monitor, atau tinggi monitor.
- Cal/OSHA, *Computer Ergonomics* (booklet): panduan umum tinggi/jarak monitor. <https://www.dir.ca.gov/dosh/dosh_publications/computerErgo.pdf> (angka belum diekstraksi pada proyek ini).

## Protokol validasi yang disarankan
1. **Desain:** studi concurrent validity, 30+ peserta dewasa (hitung ukuran sampel formal dengan target ICC/MAE sebelum mulai), duduk di workstation nyata dan terkontrol dengan 3–5 pengaturan kursi/meja.
2. **Standar emas:** goniometer/inklinometer oleh dua penilai terlatih, atau sistem mocap marker (mis. Vicon) bila tersedia; foto diambil bersamaan.
3. **Variasi:** dua model ponsel, dua jarak kamera, pencahayaan baik/buruk, pakaian ketat/longgar, kamera 0°/15°/30° dari tegak lurus (menguji sensitivitas sudut kamera).
4. **Luaran:** MAE dan bias (Bland-Altman) per sudut, ICC antar-penilai dan uji-ulang, persentase frame/sesi "tidak dapat dinilai", dan akurasi status sesuai/perlu diperhatikan terhadap penilaian ergonom.
5. **Ambang:** panel ergonom/K3 meninjau `web/js/analysis/thresholds.js`; catat versi dan tanggal tinjauan pada `reviewStatus`.
6. **Etik:** persetujuan etik dan informed consent; data foto peserta tidak digunakan untuk melatih model tanpa persetujuan terpisah.
