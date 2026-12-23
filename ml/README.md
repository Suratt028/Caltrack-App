# CalTrack food classifier

โมเดลเริ่มต้นสำหรับจำชื่ออาหารไทยจากรูป ได้ top-1 89.4% กับชุดทดสอบ THFOOD-50 **ยังไม่ได้เชื่อมกับแอป** อ่านความรู้พื้นฐานและแผนได้ที่ [docs/scan-model.md](../docs/scan-model.md)

| ไฟล์ | หน้าที่ |
| --- | --- |
| `make_synthetic.py` | วาดรูปปลอมสำหรับทดสอบว่าโค้ดทำงาน |
| `extract_parquet.py` | แยกรูปออกจากไฟล์ Parquet ของ Hugging Face |
| `prepare.py` | ตรวจรูป ลบรูปซ้ำ ย่อ และแบ่ง train/val/test |
| `train.py` | transfer learning บน MobileNetV3-Large |
| `evaluate.py` | top-1, top-5, confusion matrix และเกณฑ์ความมั่นใจ |
| `predict.py` | ทายรูปเดียว ตอบเป็น JSON พร้อม `foodId` |
| `labels.py`, `label-map.json` | จับคู่ชื่อประเภทกับ `foodId` |

## ติดตั้ง

ต้องใช้ Python 3.14 พื้นที่ว่างประมาณ 6 GB และการ์ดจอ NVIDIA (ไม่มีก็ใช้ `--device cpu` ได้ แต่ช้ากว่ามาก) ดาวน์โหลดประมาณ 2.6 GB

```powershell
cd ml
```

```powershell
py -3.14 -m venv .venv
```

```powershell
.venv\Scripts\python -m pip install --no-cache-dir -r requirements.txt
```

`train.py` จะดาวน์โหลดน้ำหนักที่ฝึกมาแล้วประมาณ 21 MB ครั้งแรก เก็บไว้ใน `ml/.cache`

## ทดสอบโดยไม่ใช้รูปจริง

```powershell
.venv\Scripts\python make_synthetic.py
```

```powershell
.venv\Scripts\python prepare.py data\synthetic-raw --out data\synthetic
```

```powershell
.venv\Scripts\python train.py --data data\synthetic --out runs\synthetic --head-epochs 2 --fine-tune-epochs 3
```

```powershell
.venv\Scripts\python evaluate.py --data data\synthetic --model runs\synthetic\best.pt
```

รูปเหล่านี้เป็นรูปทรงสี ไม่ใช่อาหาร **คะแนนที่ได้ไม่ใช่ความแม่นยำของโมเดลจำอาหาร**

## ใช้รูปจริง

วางรูปเป็น `data\raw\<ชื่อประเภท>\*.jpg` หรือ `data\raw\{train,val,test}\<ชื่อประเภท>\*.jpg` ถ้าชุดข้อมูลแบ่งมาแล้ว ชื่อประเภทต้องตรงกับ `label-map.json` ตรวจสัญญาอนุญาตก่อนดาวน์โหลดทุกครั้ง

ถ้าเป็นไฟล์ Parquet จาก Hugging Face (ผลของเราใช้ `thean/THFOOD-50` revision `f9663dc24a70b15fb8997991288b11694618bfa5`) ให้แยกรูปก่อน:

```powershell
.venv\Scripts\python extract_parquet.py data\thfood50-parquet
```

```powershell
.venv\Scripts\python prepare.py data\raw
```

```powershell
.venv\Scripts\python train.py
```

```powershell
.venv\Scripts\python evaluate.py
```

```powershell
.venv\Scripts\python predict.py C:\path\to\photo.jpg
```

ผลอยู่ใน `runs\baseline\`: `metrics.json`, `per-class.csv`, `confusion-matrix.csv/.png`, `confused-pairs.csv` และ `history.csv` ใช้ `evaluate.py` เมื่อเลือกค่าต่างๆ เสร็จแล้วเท่านั้น ถ้าปรับค่าตามผลชุดทดสอบซ้ำๆ คะแนนจะสูงเกินจริง

ใน `confusion-matrix.png` ช่องยิ่งเข้มยิ่งมีรูปมาก แนวทแยงที่เข้มคือดี ลำดับแถวและคอลัมน์เหมือนใน `confusion-matrix.csv`

## ขนาดที่ตั้งไว้ให้เครื่องนี้

RTX 2050 (VRAM 4 GB), RAM 8 GB: batch 32, รูป 224 พิกเซล, mixed precision, CPU 4 threads และ `--workers 0` เพราะ RAM เหลือน้อย ถ้าหน่วยความจำการ์ดจอไม่พอ ใช้ `--batch 16`

ใช้ seed 42 เหมือนกันทุกครั้ง ผลควรใกล้เคียงกัน แต่อาจต่างเล็กน้อยเมื่อเปลี่ยนการ์ดจอหรือรุ่นไลบรารี

รูป น้ำหนักโมเดล และ `runs/` ไม่ถูก commit (ดู `.gitignore`) ตารางผลของรอบที่อ้างในคู่มือเก็บไว้ใน `results/`
