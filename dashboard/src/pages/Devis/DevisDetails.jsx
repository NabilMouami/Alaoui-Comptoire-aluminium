import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Container,
  Row,
  Col,
  Card,
  Badge,
  Button,
  Input,
  Spinner,
  Alert,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from "reactstrap";
import {
  FiPrinter,
  FiDownload,
  FiSave,
  FiFileText,
  FiUser,
  FiShoppingCart,
  FiArrowLeft,
  FiCalendar,
  FiCreditCard,
  FiPlus,
  FiMinus,
  FiTrash2,
  FiXCircle,
} from "react-icons/fi";
import Select from "react-select";
import AsyncSelect from "react-select/async";
import axios from "axios";
import { config_url } from "@/utils/config";
import topTost from "@/utils/topTost";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";

// Devis status options
const statusOptions = [
  { value: "brouillon", label: "Brouillon" },
  { value: "envoyé", label: "Envoyé" },
  { value: "accepté", label: "Accepté" },
  { value: "refusé", label: "Refusé" },
  { value: "expiré", label: "Expiré" },
  { value: "transformé_en_facture", label: "Transformé en Facture" },
  { value: "transformé_en_bl", label: "Transformé en BL" },
  { value: "en_attente", label: "En Attente" },
];

// Convert total to French text
const totalToFrenchText = (amount) => {
  if (amount === 0) return "Zéro dirham";

  const units = [
    "",
    "un",
    "deux",
    "trois",
    "quatre",
    "cinq",
    "six",
    "sept",
    "huit",
    "neuf",
  ];
  const teens = [
    "dix",
    "onze",
    "douze",
    "treize",
    "quatorze",
    "quinze",
    "seize",
    "dix-sept",
    "dix-huit",
    "dix-neuf",
  ];
  const tens = [
    "",
    "",
    "vingt",
    "trente",
    "quarante",
    "cinquante",
    "soixante",
    "soixante",
    "quatre-vingt",
    "quatre-vingt",
  ];

  const convertLessThanOneThousand = (num) => {
    if (num === 0) return "";

    let result = "";

    // Hundreds
    if (num >= 100) {
      const h = Math.floor(num / 100);
      result += h === 1 ? "cent" : units[h] + " cent";
      num %= 100;
      if (num === 0 && h > 1) result += "s";
      if (num > 0) result += " ";
    }

    // Tens & units
    if (num < 10) {
      result += units[num];
    } else if (num < 20) {
      result += teens[num - 10];
    } else {
      const t = Math.floor(num / 10);
      const u = num % 10;

      if (t === 7) {
        result += "soixante";
        result += u === 1 ? " et onze" : "-" + teens[u];
      } else if (t === 9) {
        result += "quatre-vingt";
        result += "-" + teens[u];
      } else {
        result += tens[t];
        if (u === 1 && t !== 8) {
          result += " et un";
        } else if (u > 0) {
          result += "-" + units[u];
        }
        if (t === 8 && u === 0) result += "s";
      }
    }

    return result;
  };

  const convertNumberToWords = (num) => {
    if (num === 0) return "zéro";

    let result = "";

    // Billions
    if (num >= 1000000000) {
      const billions = Math.floor(num / 1000000000);
      result += convertLessThanOneThousand(billions) + " milliard";
      if (billions > 1) result += "s";
      num %= 1000000000;
      if (num > 0) result += " ";
    }

    // Millions
    if (num >= 1000000) {
      const millions = Math.floor(num / 1000000);
      result += convertLessThanOneThousand(millions) + " million";
      if (millions > 1) result += "s";
      num %= 1000000;
      if (num > 0) result += " ";
    }

    // Thousands
    if (num >= 1000) {
      const thousands = Math.floor(num / 1000);
      if (thousands === 1) {
        result += "mille";
      } else {
        result += convertLessThanOneThousand(thousands) + " mille";
      }
      num %= 1000;
      if (num > 0) {
        if (num < 100) result += " ";
        else result += " ";
      }
    }

    // Hundreds, tens and units
    if (num > 0) {
      result += convertLessThanOneThousand(num);
    }

    return result.trim();
  };

  const dirhams = Math.floor(amount);
  const centimes = Math.round((amount - dirhams) * 100);

  let text = convertNumberToWords(dirhams) + " dirham";
  if (dirhams > 1) text += "s";

  if (centimes > 0) {
    text += " et " + convertNumberToWords(centimes) + " centime";
    if (centimes > 1) text += "s";
  }

  return text.charAt(0).toUpperCase() + text.slice(1);
};

const DevisDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [devis, setDevis] = useState(null);
  const [formData, setFormData] = useState({
    status: "brouillon",
    notes: "",
    conditions_reglement: "",
    objet: "",
    conditions_generales: "",
  });
  const [totalText, setTotalText] = useState("");
  const [isCalculatingTotal, setIsCalculatingTotal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Product management state
  const [lineItems, setLineItems] = useState([]);
  const [allProduits, setAllProduits] = useState([]);
  const [loadingProduits, setLoadingProduits] = useState(true);
  const [isEditProductsMode, setIsEditProductsMode] = useState(false);

  // Product Details Modal state
  const [showProductModal, setShowProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productQty, setProductQty] = useState(1);
  const [productPrice, setProductPrice] = useState(0);
  const [productDescription, setProductDescription] = useState("");
  const [productUnite, setProductUnite] = useState("unité");
  const [editingProductIndex, setEditingProductIndex] = useState(null); // For editing existing product
  const selectRef = useRef();

  // Fetch devis details
  useEffect(() => {
    if (id) {
      fetchDevisDetails();
    }
  }, [id]);

  // Fetch products when opening product edit mode
  useEffect(() => {
    if (isEditProductsMode) {
      fetchAllProduits();
    }
  }, [isEditProductsMode]);

  const fetchAllProduits = async () => {
    try {
      setLoadingProduits(true);
      const token =
        localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.get(`${config_url}/api/produits`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const options = (response.data?.produits || []).map((produit) => ({
        value: produit.id,
        label: `${produit.reference} - ${produit.designation}`,
        data: {
          ...produit,
          displayText: `${produit.reference} - ${produit.designation} (Stock: ${produit.qty}, Prix: ${produit.prix_vente} DH)`,
        },
      }));

      setAllProduits(options);
    } catch (error) {
      console.error("Error loading produits:", error);
    } finally {
      setLoadingProduits(false);
    }
  };

  const loadProduits = async (inputValue) => {
    if (!inputValue || inputValue.length < 2) {
      return allProduits.slice(0, 20);
    }

    const searchTerm = inputValue.toLowerCase().trim();

    const filtered = allProduits.filter((option) => {
      const produit = option.data;
      return (
        produit.reference?.toLowerCase().includes(searchTerm) ||
        produit.designation?.toLowerCase().includes(searchTerm) ||
        produit.categorie?.toLowerCase().includes(searchTerm)
      );
    });

    if (filtered.length >= 5) {
      return filtered;
    }

    try {
      const token =
        localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.get(
        `${config_url}/api/produits/search?q=${inputValue}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const options = (response.data.produits || []).map((produit) => ({
        value: produit.id,
        label: `${produit.reference} - ${produit.designation}`,
        data: {
          ...produit,
          displayText: `${produit.reference} - ${produit.designation} (Stock: ${produit.qty}, Prix: ${produit.prix_vente} DH)`,
        },
      }));

      const allResults = [...filtered, ...options];
      const uniqueResults = allResults.filter(
        (option, index, self) =>
          index === self.findIndex((o) => o.value === option.value),
      );

      return uniqueResults;
    } catch (error) {
      console.error("Error searching produits:", error);
      return filtered;
    }
  };

  // Calculate line item total
  const calculateLineTotal = (quantite, prix_unitaire) => {
    return (parseFloat(quantite) || 0) * (parseFloat(prix_unitaire) || 0);
  };

  // Handle product selection - opens modal
  const handleProductSelect = (selectedOption) => {
    if (!selectedOption) return;

    // Check if product already exists
    if (lineItems.some((item) => item.produit_id === selectedOption.value)) {
      topTost("Ce produit existe déjà dans le devis", "warning");
      if (selectRef.current) {
        selectRef.current.setValue(null);
      }
      return;
    }

    // Check stock
    if (selectedOption.data.qty <= 0) {
      topTost("Ce produit n'est pas en stock", "warning");
      if (selectRef.current) {
        selectRef.current.setValue(null);
      }
      return;
    }

    // Set selected product and open modal
    setSelectedProduct({
      ...selectedOption.data,
      originalPrice: selectedOption.data.prix_vente,
    });
    setProductQty(1);
    setProductPrice(selectedOption.data.prix_vente);
    setProductDescription("");
    setProductUnite(selectedOption.data.unite || "unité");
    setEditingProductIndex(null);
    setShowProductModal(true);

    // Clear the select input
    if (selectRef.current) {
      setTimeout(() => {
        selectRef.current.setValue(null);
      }, 100);
    }
  };

  // Open modal for editing existing product
  const handleEditProduct = (index) => {
    const item = lineItems[index];
    setSelectedProduct({
      id: item.produit_id,
      reference: item.reference,
      designation: item.designation,
      qty: item.quantite, // Use existing quantity as stock for validation
      prix_vente: item.prix_unitaire,
      unite: item.unite,
      originalPrice: item.prix_unitaire,
      // Add other fields if needed
    });
    setProductQty(item.quantite);
    setProductPrice(item.prix_unitaire);
    setProductDescription(item.description || "");
    setProductUnite(item.unite || "unité");
    setEditingProductIndex(index);
    setShowProductModal(true);
  };

  // Add or update product from modal
  const addProductToTable = () => {
    if (!selectedProduct) return;

    // Validate quantity
    if (productQty < 1) {
      topTost("La quantité doit être au moins 1", "warning");
      return;
    }

    // Validate price
    if (productPrice <= 0) {
      topTost("Le prix unitaire doit être supérieur à 0", "warning");
      return;
    }

    if (editingProductIndex !== null) {
      // Update existing product
      const updatedItems = [...lineItems];
      updatedItems[editingProductIndex] = {
        ...updatedItems[editingProductIndex],
        quantite: productQty,
        prix_unitaire: parseFloat(productPrice.toFixed(2)),
        total_ligne: parseFloat((productPrice * productQty).toFixed(2)),
        description: productDescription,
        unite: productUnite,
      };
      setLineItems(updatedItems);
      topTost("Produit mis à jour avec succès", "success");
    } else {
      // Add new product
      const newItem = {
        id: Date.now(),
        produit_id: selectedProduct.id,
        reference: selectedProduct.reference,
        designation: selectedProduct.designation,
        quantite: productQty,
        prix_unitaire: parseFloat(productPrice.toFixed(2)),
        total_ligne: parseFloat((productPrice * productQty).toFixed(2)),
        description: productDescription,
        unite: productUnite,
        rowId: `${selectedProduct.id}-${Date.now()}`,
      };
      setLineItems((prev) => [...prev, newItem]);
      topTost("Produit ajouté avec succès", "success");
    }

    // Reset modal state
    handleModalClose();
  };

  // Remove product line
  const handleRemoveProduct = (index) => {
    const updatedItems = [...lineItems];
    updatedItems.splice(index, 1);
    setLineItems(updatedItems);
    topTost("Produit supprimé", "info");
  };

  // Update line item field (for inline editing)
  const handleLineItemChange = (index, field, value) => {
    const updatedItems = [...lineItems];
    updatedItems[index][field] = value;

    if (field === "quantite" || field === "prix_unitaire") {
      updatedItems[index].total_ligne = calculateLineTotal(
        updatedItems[index].quantite,
        updatedItems[index].prix_unitaire,
      );
    }

    setLineItems(updatedItems);
  };

  // Close modal and reset state
  const handleModalClose = () => {
    setShowProductModal(false);
    setSelectedProduct(null);
    setProductQty(1);
    setProductPrice(0);
    setProductDescription("");
    setProductUnite("unité");
    setEditingProductIndex(null);
  };

  // Calculate totals
  const calculateTotals = () => {
    const montant_ht = lineItems.reduce(
      (sum, item) => sum + (item.total_ligne || 0),
      0,
    );
    const montant_ttc = montant_ht;
    return {
      montant_ht: montant_ht.toFixed(2),
      montant_ttc: montant_ttc.toFixed(2),
    };
  };

  const totals = calculateTotals();

  const fetchDevisDetails = async () => {
    try {
      setLoading(true);
      const token =
        localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.get(`${config_url}/api/devis/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const devisData = response.data.devis || response.data;
      setDevis(devisData);

      setFormData({
        status: devisData.status || "brouillon",
        notes: devisData.notes || "",
        conditions_reglement: devisData.conditions_reglement || "",
        objet: devisData.objet || "",
        conditions_generales: devisData.conditions_generales || "",
      });

      // Initialize line items from existing products
      const existingProducts = (devisData.produits || []).map(
        (prod, index) => ({
          id: prod.id || index,
          produit_id: prod.id,
          reference: prod.reference,
          designation: prod.designation,
          quantite: parseFloat(prod.DevisProduit?.quantite || 0),
          prix_unitaire: parseFloat(prod.DevisProduit?.prix_unitaire || 0),
          total_ligne: parseFloat(prod.DevisProduit?.total_ligne || 0),
          description: prod.DevisProduit?.description || "",
          unite: prod.DevisProduit?.unite || "unité",
          rowId: `${prod.id}-${Date.now()}`,
        }),
      );
      setLineItems(existingProducts);
    } catch (error) {
      console.error("Error fetching devis details:", error);
      topTost("Erreur lors du chargement du devis", "error");
      navigate("/devis");
    } finally {
      setLoading(false);
    }
  };

  // Calculate total in French text
  useEffect(() => {
    const calculateTotalText = () => {
      if (devis) {
        const total = parseFloat(devis.montant_ttc) || 0;
        if (total > 0) {
          setIsCalculatingTotal(true);
          try {
            const text = totalToFrenchText(total);
            setTotalText(text);
          } catch (error) {
            console.error("Error converting total to French text:", error);
            setTotalText(`${total.toFixed(2)} dirhams`);
          } finally {
            setIsCalculatingTotal(false);
          }
        } else {
          setTotalText("Zéro dirham");
        }
      }
    };

    if (devis) {
      calculateTotalText();
    }
  }, [devis]);

  if (loading) {
    return (
      <Container className="py-5">
        <div
          className="d-flex justify-content-center align-items-center"
          style={{ minHeight: "60vh" }}
        >
          <Spinner color="primary" />
          <span className="ms-3">Chargement du devis...</span>
        </div>
      </Container>
    );
  }

  if (!devis) {
    return (
      <Container className="py-5">
        <Alert color="danger">Devis introuvable</Alert>
        <Button color="primary" onClick={() => navigate("/devis/list")}>
          <FiArrowLeft className="me-2" />
          Retour à la liste
        </Button>
      </Container>
    );
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case "brouillon":
        return "warning";
      case "envoyé":
        return "primary";
      case "accepté":
        return "success";
      case "refusé":
        return "danger";
      case "expiré":
        return "dark";
      case "transformé_en_facture":
        return "info";
      case "transformé_en_bl":
        return "info";
      case "en_attente":
        return "secondary";
      default:
        return "secondary";
    }
  };

  const getStatusLabel = (status) => {
    return statusOptions.find((opt) => opt.value === status)?.label || status;
  };

  const total = parseFloat(devis.montant_ttc) || 0;

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const formatAmount = (value) =>
    Number(value || 0).toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const handleSave = async () => {
    try {
      // Validate products if in product edit mode
      if (isEditProductsMode) {
        if (lineItems.length === 0) {
          topTost("Veuillez ajouter au moins un produit", "warning");
          return;
        }

        for (const item of lineItems) {
          if (!item.quantite || item.quantite <= 0) {
            topTost(
              `La quantité doit être positive pour ${item.designation}`,
              "warning",
            );
            return;
          }
          if (!item.prix_unitaire || item.prix_unitaire < 0) {
            topTost(
              `Le prix doit être positif pour ${item.designation}`,
              "warning",
            );
            return;
          }
        }
      }

      const updateData = {
        status: formData.status,
        notes: formData.notes,
        conditions_reglement: formData.conditions_reglement,
        objet: formData.objet,
        conditions_generales: formData.conditions_generales,
      };

      // Add products if in product edit mode
      if (isEditProductsMode && lineItems.length > 0) {
        updateData.produits = lineItems.map((item) => ({
          produit_id: item.produit_id,
          quantite: item.quantite,
          prix_unitaire: item.prix_unitaire,
          description: item.description || null,
          unite: item.unite || "unité",
        }));
      }

      const token =
        localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.put(
        `${config_url}/api/devis/${id}`,
        updateData,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data.devis) {
        setDevis(response.data.devis);
        // Re-initialize line items with updated data
        const existingProducts = (response.data.devis.produits || []).map(
          (prod) => ({
            id: prod.id,
            produit_id: prod.id,
            reference: prod.reference,
            designation: prod.designation,
            quantite: parseFloat(prod.DevisProduit?.quantite || 0),
            prix_unitaire: parseFloat(prod.DevisProduit?.prix_unitaire || 0),
            total_ligne: parseFloat(prod.DevisProduit?.total_ligne || 0),
            description: prod.DevisProduit?.description || "",
            unite: prod.DevisProduit?.unite || "unité",
          }),
        );
        setLineItems(existingProducts);
      }

      setIsEditing(false);
      setIsEditProductsMode(false);
      topTost("Devis mis à jour avec succès!", "success");
    } catch (error) {
      console.error("Error saving devis:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Erreur lors de la mise à jour du devis";
      topTost(errorMessage, "error");
    }
  };

  const handleCancelEdit = () => {
    // Reset line items to original products
    const existingProducts = (devis?.produits || []).map((prod) => ({
      id: prod.id,
      produit_id: prod.id,
      reference: prod.reference,
      designation: prod.designation,
      quantite: parseFloat(prod.DevisProduit?.quantite || 0),
      prix_unitaire: parseFloat(prod.DevisProduit?.prix_unitaire || 0),
      total_ligne: parseFloat(prod.DevisProduit?.total_ligne || 0),
      description: prod.DevisProduit?.description || "",
      unite: prod.DevisProduit?.unite || "unité",
    }));
    setLineItems(existingProducts);
    setIsEditProductsMode(false);
  };

  const formatDateWithTime = (dateInput) => {
    if (!dateInput) return "—";
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handlePrint = () => {
    if (!devis) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const creationDateFormatted = formatDateWithTime(devis.date_creation);
    const totalText = totalToFrenchText(total);

    const content = `
<!DOCTYPE html>
<html>
<head>
  <title>DEVIS ${devis.num_devis}</title>
  <meta charset="UTF-8" />

  <style>
    @page { size: A4; margin: 10mm; }

    * { box-sizing: border-box; text-transform: uppercase; }

    body {
      font-family: Arial, sans-serif;
      font-size: 0.6rem;
      margin: 0;
      padding: 5mm;
      color: #000;
    }

    h2 { font-size: 0.9rem; margin: 0; }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 15px;
    }

    th, td {
      border: 1.5px solid #000;
      padding: 5px;
    }

    th {
      background: #f2f2f2;
      text-align: center;
    }

    td { font-size: 0.8rem; }

    .net-box {
      display: flex;
      justify-content: flex-end;
      gap: 20px;
        font-size: 20px;
      margin-top: 20px;
      font-weight: bold;
    }

    .net-label, .net-amount {
      border: 2px solid #000;
      padding: 10px 16px;
        font-size: 20px;
    }

    .italic {
      margin-top: 10px;
      text-align: right;
      font-style: italic;
      font-weight: bold;
      font-size: 0.7rem;
    }
  </style>
</head>

<body>

  <div style="display:flex;justify-content:space-between;align-items:center;">
    <h2>DEVIS</h2>
    <div>ALUMINIUM EL-ALAOUI – Tél: +212 600-537325</div>
  </div>

  <div style="display:flex;justify-content:space-between;margin:20px 0;">
    <div>
      <strong>Nom Client :</strong><br/>
      ${devis.client_name || devis.client?.nom_complete || "—"}
    </div>
    <div style="text-align:right;">
      <strong>N° Devis :</strong> ${devis.num_devis}<br/>
      <strong>Date création :</strong> ${creationDateFormatted}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Code</th>
        <th>Désignation</th>
        <th>Qté</th>
        <th>Prix U</th>
        <th>Montant</th>
      </tr>
    </thead>
    <tbody>
      ${(devis.produits || [])
        .map(
          (p) => `
        <tr>
          <td>${p.reference || "—"}</td>
          <td>${p.designation || "—"}</td>
          <td style="text-align:center;">
            ${Number(p.DevisProduit?.quantite || 0).toFixed(2)}
          </td>
          <td style="text-align:right;">
            ${formatAmount(p.DevisProduit?.prix_unitaire)}
          </td>
          <td style="text-align:center;font-weight: bold">
            ${formatAmount(p.DevisProduit?.total_ligne)}
          </td>
        </tr>
      `,
        )
        .join("")}
    </tbody>
  </table>

  <div class="net-box">
    <span class="net-label">Total à payer</span>
    <span class="net-amount">${formatAmount(total)} DH</span>
  </div>

  <div class="italic">${totalText}</div>

  <script>
    window.onload = function () {
      window.print();
      setTimeout(() => window.close(), 100);
    };
  </script>
</body>
</html>
`;

    printWindow.document.open();
    printWindow.document.write(content);
    printWindow.document.close();
  };

  const generateAndDownloadPDF = async () => {
    try {
      const container = document.createElement("div");

      container.style.width = "210mm";
      container.style.padding = "10mm";
      container.style.fontFamily = "Arial, sans-serif";
      container.style.fontSize = "0.6rem";
      container.style.textTransform = "uppercase";
      container.style.position = "absolute";
      container.style.left = "-9999px";

      const creationDateFormatted = formatDateWithTime(devis.date_creation);
      const totalText = totalToFrenchText(total);

      container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:15px;">
        <h2 style="font-size:0.9rem;margin:0;">DEVIS</h2>
        <div>ALUMINIUM EL-ALAOUI – Tél: +212 600-537325</div>
      </div>

      <div style="display:flex;justify-content:space-between;margin-bottom:15px;">
        <div>
          <strong>Nom Client :</strong><br/>
          ${devis.client_name || devis.client?.nom_complete || "—"}
        </div>
        <div style="text-align:right;">
          <strong>N° Devis :</strong> ${devis.num_devis}<br/>
          <strong>Date création :</strong> ${creationDateFormatted}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            ${["Code", "Désignation", "Qté", "Prix U", "Montant"]
              .map(
                (h) => `
              <th style="border:1.5px solid #000;padding:5px;background:#f2f2f2;">
                ${h}
              </th>
            `,
              )
              .join("")}
          </tr>
        </thead>
        <tbody>
          ${(devis.produits || [])
            .map(
              (p) => `
            <tr>
              <td style="border:1.5px solid #000;padding:5px;">${p.reference || "—"}</td>
              <td style="border:1.5px solid #000;padding:5px;">${p.designation || "—"}</td>
              <td style="border:1.5px solid #000;padding:5px;text-align:center;">
                ${Number(p.DevisProduit?.quantite || 0).toFixed(2)}
              </td>
              <td style="border:1.5px solid #000;padding:5px;text-align:right;">
                ${formatAmount(p.DevisProduit?.prix_unitaire)}
              </td>
              <td style="border:1.5px solid #000;padding:5px;text-align:right;">
                ${formatAmount(p.DevisProduit?.total_ligne)}
              </td>
            </tr>
          `,
            )
            .join("")}
        </tbody>
      </table>

      <div style="margin-top:20px;text-align:right;">
        <div style="display:inline-flex;gap:15px;font-weight:bold;">
          <span style="border:2px solid #000;padding:8px 14px;">
            Total à payer
          </span>
          <span style="border:2px solid #000;padding:8px 14px;">
            ${formatAmount(total)} DH
          </span>
        </div>

        <div style="margin-top:10px;font-style:italic;font-weight:bold;font-size:0.7rem;">
          ${totalText}
        </div>
      </div>
    `;

      document.body.appendChild(container);

      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: "#fff",
      });

      document.body.removeChild(container);

      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;

      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        0,
        0,
        pageWidth,
        imgHeight,
      );
      pdf.save(`Devis-${devis.num_devis}.pdf`);

      topTost("PDF généré et téléchargé !", "success");
    } catch (err) {
      console.error(err);
      topTost("Erreur lors de la génération du PDF", "error");
    }
  };

  const formatDate = (dateInput) => {
    if (!dateInput) return "";

    const d = new Date(dateInput);
    return d.toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const issueDate = devis.date_creation
    ? new Date(devis.date_creation)
    : new Date();

  return (
    <Container className="py-4">
      {/* Header with back button */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <Button
            color="light"
            className="mb-2"
            onClick={() => navigate("/devis")}
          >
            <FiArrowLeft className="me-2" />
            Retour à la liste
          </Button>
          <h2 className="mb-0">
            <FiFileText className="me-2" />
            Devis #{devis.num_devis}
            <Badge color={getStatusBadge(formData.status)} className="ms-2">
              {getStatusLabel(formData.status)}
            </Badge>
          </h2>
        </div>

        <div className="d-flex gap-2">
          <Button onClick={handlePrint} color="outline-primary">
            <FiPrinter className="me-2" />
            Imprimer
          </Button>
          <Button onClick={generateAndDownloadPDF} color="outline-secondary">
            <FiDownload className="me-2" />
            PDF
          </Button>
        </div>
      </div>

      <Row>
        {/* Client Information */}
        <Col md={6}>
          <Card className="p-3 mb-4">
            <h5>
              <FiUser className="me-2" />
              Informations Client
            </h5>
            <div className="p-2">
              <p>
                <strong>Nom:</strong>{" "}
                {devis.client_name ||
                  devis.client?.nom_complete ||
                  "Client inconnu"}
              </p>
              <p>
                <strong>Téléphone:</strong>{" "}
                {devis.client_phone ||
                  devis.client?.telephone ||
                  "Non spécifié"}
              </p>
              {devis.client?.email && (
                <p>
                  <strong>Email:</strong> {devis.client.email}
                </p>
              )}
              {devis.client?.address && (
                <p>
                  <strong>Adresse:</strong> {devis.client.address}
                </p>
              )}
            </div>
          </Card>
        </Col>

        {/* Devis Information */}
        <Col md={6}>
          <Card className="p-3 mb-4">
            <h5>
              <FiCalendar className="me-2" />
              Informations du Devis
            </h5>
            <div className="p-2">
              <p>
                <strong>Date création:</strong> {formatDate(issueDate)}
              </p>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Status and Notes - Editable when in edit mode */}
      {(isEditing || isEditProductsMode) && (
        <Row className="mb-4">
          <Col md={4}>
            <Card className="p-3">
              <label className="form-label">
                <FiCreditCard className="me-2" />
                Statut
              </label>
              <Select
                value={statusOptions.find(
                  (opt) => opt.value === formData.status,
                )}
                onChange={(opt) => handleInputChange("status", opt.value)}
                options={statusOptions}
                styles={{
                  control: (base) => ({
                    ...base,
                    borderColor: "#ced4da",
                    "&:hover": {
                      borderColor: "#80bdff",
                    },
                  }),
                }}
              />
            </Card>
          </Col>

          <Col md={8}>
            <Card className="p-3">
              <label className="form-label">Notes</label>
              <Input
                type="textarea"
                rows="3"
                value={formData.notes}
                onChange={(e) => handleInputChange("notes", e.target.value)}
                placeholder="Notes supplémentaires..."
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* Products Section */}
      <Card className="p-3 mb-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5>
            <FiShoppingCart className="me-2" />
            Produits
          </h5>
          {!isEditProductsMode && (
            <Button
              color="primary"
              size="sm"
              onClick={() => setIsEditProductsMode(true)}
            >
              <FiPlus className="me-1" />
              Modifier les produits
            </Button>
          )}
        </div>

        {isEditProductsMode ? (
          <div className="border rounded p-3 bg-light">
            {/* Product Selector */}
            <div className="mb-3">
              <label className="form-label">Ajouter un produit</label>
              <AsyncSelect
                ref={selectRef}
                cacheOptions
                loadOptions={loadProduits}
                defaultOptions={allProduits.slice(0, 20)}
                onChange={handleProductSelect}
                placeholder="Rechercher un produit..."
                isLoading={loadingProduits}
                isClearable
                formatOptionLabel={(option) => (
                  <div>
                    <div className="font-semibold">{option.label}</div>
                    <div className="text-sm text-muted">
                      Stock: {option.data.qty} | Prix: {option.data.prix_vente}{" "}
                      DH
                    </div>
                  </div>
                )}
                styles={{
                  control: (base) => ({
                    ...base,
                    minHeight: "45px",
                    borderColor: "#dee2e6",
                    "&:hover": {
                      borderColor: "#405189",
                    },
                  }),
                  menu: (base) => ({
                    ...base,
                    zIndex: 9999,
                  }),
                }}
              />
              <small className="text-muted mt-1 d-block">
                {allProduits.length} produits disponibles
              </small>
            </div>

            {/* Line Items Table */}
            {lineItems.length > 0 ? (
              <div className="table-responsive">
                <table className="table table-bordered table-sm">
                  <thead className="table-light">
                    <tr>
                      <th>Code</th>
                      <th>Désignation</th>
                      <th style={{ width: "100px" }}>Quantité</th>
                      <th style={{ width: "120px" }}>Prix Unitaire</th>
                      <th style={{ width: "120px" }}>Total Ligne</th>
                      <th style={{ width: "100px" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((item, index) => (
                      <tr key={item.rowId || item.id || index}>
                        <td>{item.reference || "—"}</td>
                        <td>{item.designation || "Produit"}</td>
                        <td>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.quantite}
                            onChange={(e) =>
                              handleLineItemChange(
                                index,
                                "quantite",
                                parseFloat(e.target.value) || 0,
                              )
                            }
                            min="0"
                            step="0.01"
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.prix_unitaire}
                            onChange={(e) =>
                              handleLineItemChange(
                                index,
                                "prix_unitaire",
                                parseFloat(e.target.value) || 0,
                              )
                            }
                            min="0"
                            step="0.01"
                          />
                        </td>
                        <td className="text-end fw-bold">
                          {item.total_ligne?.toFixed(2) || "0.00"}
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            <Button
                              color="info"
                              size="sm"
                              onClick={() => handleEditProduct(index)}
                              className="p-1"
                              title="Modifier"
                            >
                              <FiFileText size={14} />
                            </Button>
                            <Button
                              color="danger"
                              size="sm"
                              onClick={() => handleRemoveProduct(index)}
                              className="p-1"
                              title="Supprimer"
                            >
                              <FiXCircle size={14} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="table-light">
                      <td colSpan="4" className="text-end fw-bold">
                        Total HT:
                      </td>
                      <td className="text-end fw-bold">
                        {totals.montant_ht} DH
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="text-center text-muted py-3">
                <FiShoppingCart size={40} className="mb-2" />
                <p>
                  Aucun produit ajouté. Recherchez et ajoutez un produit
                  ci-dessus.
                </p>
              </div>
            )}

            <div className="d-flex justify-content-end mt-2 gap-2">
              <Button color="secondary" size="sm" onClick={handleCancelEdit}>
                Annuler les modifications
              </Button>
            </div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-bordered">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Désignation</th>
                  <th>Quantité</th>
                  <th>Prix Unitaire</th>
                  <th>Total Ligne</th>
                </tr>
              </thead>
              <tbody>
                {(devis.produits || []).map((prod, index) => (
                  <tr key={prod.id || index}>
                    <td>{prod.reference || "N/A"}</td>
                    <td>{prod.designation || "Produit"}</td>
                    <td>
                      {parseFloat(prod.DevisProduit?.quantite || 0).toFixed(2)}
                    </td>
                    <td>
                      {parseFloat(
                        prod.DevisProduit?.prix_unitaire || 0,
                      ).toFixed(2)}
                    </td>
                    <td>
                      {parseFloat(prod.DevisProduit?.total_ligne || 0).toFixed(
                        2,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Summary Section */}
      <Card className="p-3">
        <h5>Résumé du Devis</h5>
        <Row>
          <Col md={6}>
            <div className="p-3">
              <p>
                <strong>N° Devis:</strong> {devis.num_devis}
              </p>
              <p>
                <strong>Client:</strong>{" "}
                {devis.client_name ||
                  devis.client?.nom_complete ||
                  "Client inconnu"}
              </p>
              <p>
                <strong>Produits:</strong> {devis.produits?.length || 0}{" "}
                article(s)
              </p>
              <p>
                <strong>Statut:</strong> {getStatusLabel(formData.status)}
              </p>
              {formData.notes && (
                <div className="mt-3">
                  <strong>Notes:</strong>
                  <p className="text-muted">{formData.notes}</p>
                </div>
              )}
            </div>
          </Col>

          <Col md={6}>
            <div className="p-3 bg-light rounded">
              <div className="d-flex justify-content-between fw-bold border-top pt-2">
                <span>Total a Payer:</span>
                <span>{total.toFixed(2)} </span>
              </div>
              {isCalculatingTotal ? (
                <div
                  className="text-start mt-2"
                  style={{ fontSize: "0.85em", fontStyle: "italic" }}
                >
                  <small>Calcul en cours...</small>
                </div>
              ) : totalText ? (
                <div
                  className="text-start mt-2"
                  style={{ fontSize: "0.85em", fontStyle: "italic" }}
                >
                  <small>Arrêté le présent devis à la somme de :</small>
                  <br />
                  <strong>{totalText}</strong>
                </div>
              ) : null}
            </div>
          </Col>
        </Row>
      </Card>

      {/* Action Buttons Footer */}
      <div className="d-flex justify-content-between mt-4 pt-3 border-top">
        <div>
          <Button
            onClick={handlePrint}
            color="outline-primary"
            className="mt-2"
          >
            <FiPrinter className="me-2" />
            Imprimer
          </Button>
          <Button
            onClick={generateAndDownloadPDF}
            color="outline-secondary"
            className="mt-4"
          >
            <FiDownload className="me-2" />
            PDF
          </Button>
        </div>

        <div>
          {isEditing || isEditProductsMode ? (
            <>
              <Button color="success" className="me-2" onClick={handleSave}>
                <FiSave className="me-2" />
                Enregistrer
              </Button>
              <Button
                color="secondary"
                className="me-2"
                onClick={() => {
                  setIsEditing(false);
                  setIsEditProductsMode(false);
                  handleCancelEdit();
                }}
              >
                Annuler
              </Button>
            </>
          ) : (
            <Button
              color="primary"
              className="me-2"
              onClick={() => setIsEditing(true)}
            >
              <FiSave className="me-2" />
              Modifier
            </Button>
          )}
          <Button
            color="secondary"
            className="me-2"
            onClick={() => navigate("/devis/create")}
          >
            <FiArrowLeft className="me-2" />
            Retour
          </Button>
        </div>
      </div>

      {/* Product Details Modal */}
      <Modal
        isOpen={showProductModal}
        toggle={handleModalClose}
        size="md"
        backdrop="static"
      >
        <ModalHeader toggle={handleModalClose}>
          {editingProductIndex !== null
            ? "Modifier le produit"
            : "Détails du produit"}
        </ModalHeader>
        <ModalBody>
          {selectedProduct && (
            <div>
              <div className="mb-3">
                <label className="form-label fw-bold">Produit</label>
                <p className="form-control-static bg-light p-2 rounded">
                  <strong>{selectedProduct.reference}</strong> -{" "}
                  {selectedProduct.designation}
                </p>
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold">Stock disponible</label>
                <p
                  className={`form-control-static p-2 rounded ${
                    selectedProduct.qty <= 0
                      ? "bg-danger text-white"
                      : selectedProduct.qty < 10
                        ? "bg-warning"
                        : "bg-info text-white"
                  }`}
                >
                  {selectedProduct.qty} {selectedProduct.unite || "unités"}
                  {selectedProduct.qty < 10 &&
                    selectedProduct.qty > 0 &&
                    " (Stock faible)"}
                </p>
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold">
                  Quantité <span className="text-danger">*</span>
                </label>
                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setProductQty(Math.max(1, productQty - 1))}
                    disabled={productQty <= 1}
                  >
                    <FiMinus />
                  </button>
                  <input
                    type="number"
                    className="form-control text-center"
                    style={{ width: "100px" }}
                    min="1"
                    max={selectedProduct.qty || 999999}
                    value={productQty}
                    onChange={(e) => {
                      const value = parseInt(e.target.value) || 1;
                      setProductQty(
                        Math.min(
                          Math.max(1, value),
                          selectedProduct.qty || 999999,
                        ),
                      );
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() =>
                      setProductQty(
                        Math.min(selectedProduct.qty || 999999, productQty + 1),
                      )
                    }
                    disabled={
                      selectedProduct.qty && productQty >= selectedProduct.qty
                    }
                  >
                    <FiPlus />
                  </button>
                  {selectedProduct.qty > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline-info btn-sm"
                      onClick={() => setProductQty(selectedProduct.qty)}
                    >
                      Max
                    </button>
                  )}
                </div>
                {editingProductIndex === null && selectedProduct.qty > 0 && (
                  <small className="text-muted d-block mt-1">
                    Quantité maximale disponible: {selectedProduct.qty}
                  </small>
                )}
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold">
                  Prix unitaire (DH) <span className="text-danger">*</span>
                </label>
                <div className="input-group">
                  <input
                    type="number"
                    className="form-control"
                    step="0.01"
                    min="0.01"
                    value={productPrice}
                    onChange={(e) => {
                      const value = parseFloat(e.target.value) || 0;
                      setProductPrice(Math.max(0.01, value));
                    }}
                  />
                  <span className="input-group-text">DH</span>
                </div>
                <div className="d-flex justify-content-between mt-1">
                  <small className="text-muted">
                    Prix par défaut:{" "}
                    {selectedProduct.originalPrice ||
                      selectedProduct.prix_vente}{" "}
                    DH
                  </small>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-primary"
                    onClick={() =>
                      setProductPrice(
                        selectedProduct.originalPrice ||
                          selectedProduct.prix_vente,
                      )
                    }
                  >
                    Restaurer
                  </button>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold">Unité</label>
                <input
                  type="text"
                  className="form-control"
                  value={productUnite}
                  onChange={(e) => setProductUnite(e.target.value)}
                  placeholder="Ex: pièce, kg, mètre..."
                />
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold">
                  Description (Optionnel)
                </label>
                <textarea
                  className="form-control"
                  rows="2"
                  value={productDescription}
                  onChange={(e) => setProductDescription(e.target.value)}
                  placeholder="Description spécifique pour ce produit dans le devis..."
                />
              </div>

              <div className="alert alert-info mt-3">
                <div className="d-flex justify-content-between">
                  <strong>Total ligne:</strong>
                  <strong>{(productPrice * productQty).toFixed(2)} DH</strong>
                </div>
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleModalClose}
          >
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={addProductToTable}
            disabled={
              !selectedProduct ||
              productQty < 1 ||
              productPrice <= 0 ||
              (editingProductIndex === null &&
                selectedProduct?.qty > 0 &&
                productQty > selectedProduct.qty)
            }
          >
            <FiPlus className="me-1" />
            {editingProductIndex !== null
              ? "Mettre à jour"
              : "Ajouter au devis"}
          </button>
        </ModalFooter>
      </Modal>
    </Container>
  );
};

export default DevisDetailsPage;
