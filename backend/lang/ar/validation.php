<?php

return [
    'required' => 'حقل :attribute مطلوب.',
    'email' => 'حقل :attribute يجب أن يكون بريدًا إلكترونيًا صحيحًا.',
    'string' => 'حقل :attribute يجب أن يكون نصًا.',
    'integer' => 'حقل :attribute يجب أن يكون رقمًا صحيحًا.',
    'numeric' => 'حقل :attribute يجب أن يكون رقمًا.',
    'boolean' => 'حقل :attribute يجب أن يكون صح أو خطأ.',
    'array' => 'حقل :attribute يجب أن يكون قائمة.',
    'date' => 'حقل :attribute ليس تاريخًا صحيحًا.',
    'url' => 'حقل :attribute يجب أن يكون رابطًا صحيحًا.',
    'confirmed' => 'تأكيد :attribute غير مطابق.',
    'unique' => ':attribute مستخدم من قبل.',
    'exists' => ':attribute المحدد غير صالح.',
    'in' => ':attribute المحدد غير صالح.',
    'regex' => 'صيغة :attribute غير صحيحة.',
    'max' => [
        'string' => 'حقل :attribute يجب ألا يزيد عن :max حرفًا.',
        'numeric' => 'حقل :attribute يجب ألا يزيد عن :max.',
        'array' => 'حقل :attribute يجب ألا يزيد عن :max عنصرًا.',
    ],
    'min' => [
        'string' => 'حقل :attribute يجب ألا يقل عن :min أحرف.',
        'numeric' => 'حقل :attribute يجب ألا يقل عن :min.',
        'array' => 'حقل :attribute يجب ألا يقل عن :min عناصر.',
    ],
    'attributes' => [
        'email' => 'البريد الإلكتروني', 'password' => 'كلمة السر', 'name' => 'الاسم',
        'password_confirmation' => 'تأكيد كلمة السر', 'role' => 'الدور', 'phone' => 'الهاتف',
    ],
];
