INSERT INTO categories (code, name, icon) VALUES
    ('EQUIPMENT', 'Điện tử', 'laptop'),
    ('WALLET_BAG', 'Ví & Ba lô', 'briefcase'),
    ('DOCUMENT', 'Giấy tờ / Thẻ', 'file-text'),
    ('OTHER', 'Khác', 'package');

INSERT INTO campuses (code, name) VALUES
    ('LTK', 'Cơ sở 1 (Lý Thường Kiệt)'),
    ('DA', 'Cơ sở 2 (Dĩ An)');

-- Preserve the public IDs in api.md and distinguish repeated names by campus.
INSERT INTO buildings (id, campus_code, name) VALUES
    ('bld_h6', 'LTK', 'Tòa H6 (Khoa KH&KT Máy tính)'),
    ('bld_a1', 'LTK', 'Tòa A1'),
    ('bld_a4', 'LTK', 'Tòa A4'),
    ('bld_a5', 'LTK', 'Hội trường A5'),
    ('bld_b1', 'LTK', 'Tòa B1'),
    ('bld_b4', 'LTK', 'Tòa B4'),
    ('bld_c5', 'LTK', 'Tòa C5'),
    ('bld_c6', 'LTK', 'Căn tin C6'),
    ('bld_lib', 'LTK', 'Thư viện'),
    ('bld_h1', 'DA', 'Tòa H1'),
    ('bld_h2', 'DA', 'Tòa H2'),
    ('bld_h3', 'DA', 'Tòa H3'),
    ('bld_da_h6', 'DA', 'Tòa H6'),
    ('bld_da_lib', 'DA', 'Thư viện'),
    ('bld_da_canteen', 'DA', 'Căn tin'),
    ('bld_da_dorm', 'DA', 'Ký túc xá');
