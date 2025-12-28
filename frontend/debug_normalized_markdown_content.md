# Trường đại học công nghệ thông tin

## Kỳ Thi Môn: Xử Lý Ngôn Ngữ Tự Nhiên (Natural Language Processing)

Exam Type: ____________  
Semester: ____________  
Date: ____________  
Duration: ____________  
Total Marks: ____________  

---

## General Instructions
1. Answer **all** questions.  
2. Write your answers clearly in the space provided.  
3. Marks for each question are indicated in parentheses.  
4. Use concise, well-structured responses.

---

## Section A: Multiple Choice Questions  
(Each question carries **2 Marks**. Choose the best answer.)

**1. (2 Marks)**  
Trong khuôn khổ mô hình học máy cho phân loại văn bản, phát biểu nào sau đây mô tả đúng nhất bản chất của mô hình *discriminative*?  
A. Mô hình joint distribution P(X,Y), cho phép sinh dữ liệu mới.  
B. Mô hình conditional distribution P(Y|X), chỉ tập trung vào ranh giới giữa các lớp.  
C. Yêu cầu giả định các đặc trưng độc lập như Naive Bayes.  
D. Tối ưu hóa trực tiếp P(X|Y) để thu được P(Y|X).  

---

## Section B: Short Answer Questions  
(Each question carries **8 Marks**.)

**2. (8 Marks)**  
Giải thích sự khác biệt giữa **L1** và **L2 regularization** trong logistic regression.  
- Trình bày cách mỗi dạng regularization ảnh hưởng đến các hệ số β.  
- Giải thích lý do chọn dùng L1 thay vì L2 trong một số trường hợp.

  
  
  
  

---

# Answer Key

**Section A**  
1. B

**Section B**  
2. - L2 regularization (Ridge):  
  • Thêm vào hàm mất mát một hằng số η nhân với tổng bình phương các hệ số ∑β_j².  
  • Kết quả: các hệ số β được siết nhỏ lại nhưng hiếm khi bằng 0 → giữ lại tất cả đặc trưng, giảm overfitting.  
- L1 regularization (Lasso):  
  • Thêm vào hàm mất mát một hằng số η nhân với tổng giá trị tuyệt đối ∑|β_j|.  
  • Kết quả: nhiều hệ số β trở về đúng 0 → mô hình thưa (sparse), tự động chọn đặc trưng.  
- Lý do chọn L1:  
  • Khi tin rằng chỉ một số ít đặc trưng thực sự quan trọng → giảm độ phức tạp, tăng tính diễn giải.  
  • L2 phù hợp khi cần giữ lại hầu hết đặc trưng nhưng muốn phạt nặng các hệ số lớn.


